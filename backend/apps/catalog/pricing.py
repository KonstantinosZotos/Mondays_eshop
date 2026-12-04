"""
Price calculation for one order line ("2 × Freddo Espresso, oat milk, syrup: caramel").

The server never trusts prices sent by the browser or the app: they only send
WHAT the customer chose (ids), and price_line() works out the price from the
store's menu, checking every rule on the way:

- the product is on the store's menu and in stock
- every chosen modifier belongs to one of the product's groups (or to a group
  opened by a chosen modifier) and is in stock
- each group's minimum and maximum number of choices
- nesting is one level deep, and each modifier is chosen at most once

It is a pure function: it receives a Menu (selectors.store_menu) and does no
queries itself. Checkout loads the menu once for the whole cart and prices
every line against it.
"""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _

from .selectors import Menu, MenuGroup

MAX_QUANTITY = 99


# --- Input: what the customer chose ----------------------------------------------------


@dataclass(frozen=True)
class ModifierChoice:
    """A chosen modifier and, for modifiers that open a nested group, the choices in it."""

    modifier_id: int
    children: Sequence["ModifierChoice"] = ()


# --- Output: the priced line, ready to be copied into an order -------------------------


@dataclass(frozen=True)
class PricedModifier:
    modifier_id: int
    sku: str
    name: str
    group_name: str  # "Milk": orders keep it, so receipts read "Milk: Oat milk"
    price: Decimal
    children: tuple["PricedModifier", ...] = ()

    @property
    def total(self) -> Decimal:
        return self.price + sum((child.total for child in self.children), Decimal("0"))


@dataclass(frozen=True)
class PricedLine:
    product_id: int
    sku: str
    name: str
    vat_rate: int  # modifiers are taxed at the product's rate
    base_price: Decimal  # the product alone
    quantity: int
    modifiers: tuple[PricedModifier, ...] = field(default=())

    @property
    def unit_price(self) -> Decimal:
        """One item with all its modifiers."""
        return self.base_price + sum((m.total for m in self.modifiers), Decimal("0"))

    @property
    def total(self) -> Decimal:
        return self.unit_price * self.quantity


# --- Calculation -----------------------------------------------------------------------


def price_line(
    *, menu: Menu, product_id: int, choices: Sequence[ModifierChoice] = (), quantity: int = 1
) -> PricedLine:
    """Price one line, or raise ValidationError (with a `code`) explaining what's wrong."""
    if not 1 <= quantity <= MAX_QUANTITY:
        raise ValidationError(
            _("Quantity must be between 1 and %(max)s.") % {"max": MAX_QUANTITY},
            code="invalid_quantity",
        )

    product = menu.product(product_id)
    if product is None:
        raise ValidationError(_("This product isn't on the menu."), code="not_on_menu")
    if not product.is_available:
        raise ValidationError(
            _("%(product)s is out of stock.") % {"product": product.name},
            code="product_unavailable",
        )

    modifiers = _price_choices(product.modifier_groups, choices, nested=False)
    return PricedLine(
        product_id=product.id,
        sku=product.sku,
        name=product.name,
        vat_rate=product.vat_rate,
        base_price=product.price,
        quantity=quantity,
        modifiers=modifiers,
    )


def _price_choices(
    groups: list[MenuGroup], choices: Sequence[ModifierChoice], *, nested: bool
) -> tuple[PricedModifier, ...]:
    """Check and price the choices made in `groups` (one level of the tree)."""
    options = {modifier.id: (group, modifier) for group in groups for modifier in group.modifiers}
    chosen_ids = [choice.modifier_id for choice in choices]
    if len(chosen_ids) != len(set(chosen_ids)):
        raise ValidationError(_("A modifier was chosen twice."), code="duplicate_modifier")

    picks_per_group: Counter[int] = Counter()
    priced = []
    for choice in choices:
        if choice.modifier_id not in options:
            raise ValidationError(
                _("This option isn't available for this product."), code="invalid_modifier"
            )
        group, modifier = options[choice.modifier_id]
        if not modifier.is_available:
            raise ValidationError(
                _("%(option)s is out of stock.") % {"option": modifier.name},
                code="modifier_unavailable",
            )
        if nested and choice.children:
            raise ValidationError(
                _("This option isn't available for this product."), code="invalid_modifier"
            )
        picks_per_group[group.id] += 1
        children = () if nested else _price_choices(modifier.groups, choice.children, nested=True)
        priced.append(
            PricedModifier(
                modifier_id=modifier.id,
                sku=modifier.sku,
                name=modifier.name,
                group_name=group.name,
                price=modifier.price,
                children=children,
            )
        )

    for group in groups:
        picks = picks_per_group[group.id]
        if picks < group.min_choices:
            raise ValidationError(
                _("Choose at least %(min)s in “%(group)s”.")
                % {"min": group.min_choices, "group": group.name},
                code="too_few_choices",
            )
        if picks > group.max_choices:
            raise ValidationError(
                _("Choose at most %(max)s in “%(group)s”.")
                % {"max": group.max_choices, "group": group.name},
                code="too_many_choices",
            )
    return tuple(priced)


# --- xqpos ------------------------------------------------------------------------------


def xqpos_unit_price(price: Decimal, *, includes_environmental_tax: bool) -> Decimal:
    """
    The unit price to send to xqpos. xqpos adds the environmental tax
    (settings.ENVIRONMENTAL_TAX) to some products by itself and our price already
    includes it, so it is taken off here; otherwise the customer would pay it twice.
    """
    if not includes_environmental_tax:
        return price
    return max(price - settings.ENVIRONMENTAL_TAX, Decimal("0.00"))
