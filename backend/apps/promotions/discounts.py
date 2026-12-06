"""
How much a coupon takes off a cart: a pure function (no queries), so every
rule is easy to test. services.coupon_apply checks first whether the
customer may use the coupon at all.

The environmental tax (Περιβαλλοντικός φόρος, settings.ENVIRONMENTAL_TAX) is
in some products' prices but is never discounted: 10% off a €2.30 Freddo is
10% of €2.20. Items made free (free product, card rewards) stay fully free.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass, replace
from decimal import ROUND_HALF_UP, Decimal

from .models import DiscountType

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


@dataclass(frozen=True)
class CartItem:
    """One cart line as priced by the server (catalog.cart.quote_cart)."""

    product_id: int
    category_id: int
    unit_price: Decimal  # with options
    quantity: int
    fee: Decimal = ZERO  # environmental tax inside unit_price, per unit: never discounted

    @property
    def total(self) -> Decimal:
        return self.unit_price * self.quantity

    @property
    def discountable(self) -> Decimal:
        """What a percentage or amount discount may take from this line."""
        return max(self.unit_price - self.fee, ZERO) * self.quantity


@dataclass(frozen=True)
class CouponRules:
    """The parts of a coupon that decide the amount."""

    discount_type: str
    value: Decimal
    max_discount: Decimal | None = None
    product_ids: Collection[int] = ()  # empty with category_ids empty = whole cart
    category_ids: Collection[int] = ()


def discount_amount(
    rules: CouponRules, items: Sequence[CartItem], delivery_fee: Decimal
) -> Decimal:
    """The discount in euros (0 if nothing in the cart qualifies)."""
    match rules.discount_type:
        case DiscountType.FREE_DELIVERY:
            return delivery_fee
        case DiscountType.FREE_PRODUCT:
            unit = free_unit(rules, items)
            return _capped(rules, unit.unit_price) if unit else ZERO
        case DiscountType.PERCENTAGE:
            total = sum((item.discountable for item in items if _matches(rules, item)), ZERO)
            return _capped(
                rules, (total * rules.value / 100).quantize(CENT, rounding=ROUND_HALF_UP)
            )
        case DiscountType.FIXED_AMOUNT:
            total = sum((item.discountable for item in items if _matches(rules, item)), ZERO)
            return min(rules.value, total).quantize(CENT, rounding=ROUND_HALF_UP)
    raise ValueError(f"Unknown discount type: {rules.discount_type}")


def items_after(rules: CouponRules, items: Sequence[CartItem], amount: Decimal) -> list[CartItem]:
    """
    The items with a percentage or amount discount taken off their prices,
    shared out by what each line could be discounted: what a coupon code or a
    card reward that comes next is worked out on. (Unrounded: only sums of
    these are shown, rounded then.)
    """
    base = sum((item.discountable for item in items if _matches(rules, item)), ZERO)
    if not base or amount <= ZERO:
        return list(items)
    return [
        replace(
            item, unit_price=item.unit_price - amount * item.discountable / base / item.quantity
        )
        if _matches(rules, item)
        else item
        for item in items
    ]


def free_unit(rules: CouponRules, items: Sequence[CartItem]) -> CartItem | None:
    """For free-product coupons: the cheapest matching item ("any coffee"), options included."""
    return min(
        (item for item in items if _matches(rules, item)), key=lambda i: i.unit_price, default=None
    )


def _matches(rules: CouponRules, item: CartItem) -> bool:
    """Is the item one the coupon applies to? No products or categories = every item."""
    if not rules.product_ids and not rules.category_ids:
        return True
    return item.product_id in rules.product_ids or item.category_id in rules.category_ids


def _capped(rules: CouponRules, amount: Decimal) -> Decimal:
    return min(amount, rules.max_discount) if rules.max_discount is not None else amount
