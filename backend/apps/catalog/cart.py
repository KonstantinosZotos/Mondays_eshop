"""
Cart quote: the server's price for a whole cart, before checkout.

The ordering app keeps the cart in the browser, but the totals it shows come
from here, so they are always the server's prices. A line that can no longer
be ordered (out of stock, not sold in this store, options changed) is flagged
with a reason instead of failing the whole cart, so the customer can see it
and remove it.

Checkout (step 7) uses the same function before creating the order.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.stores.models import Store
from apps.stores.selectors import store_status

from .pricing import ModifierChoice, PricedLine, price_line
from .selectors import store_menu

ZERO = Decimal("0.00")
MAX_LINES = 50
LINE_NOTES_MAX_LENGTH = 140  # a product's note, e.g. "no ice"


class Fulfilment(models.TextChoices):
    DELIVERY = "delivery", _("Delivery")
    PICKUP = "pickup", _("Pickup")


class CartProblem(models.TextChoices):
    """Reasons the cart can't go to checkout yet."""

    EMPTY = "empty", _("The cart is empty.")
    UNAVAILABLE_ITEMS = "unavailable_items", _("Some items can't be ordered.")
    STORE_NOT_OPEN = "store_not_open", _("The store isn't taking orders right now.")
    FULFILMENT_UNAVAILABLE = "fulfilment_unavailable", _("The store doesn't offer this option.")
    BELOW_MINIMUM = "below_minimum", _("The minimum order for delivery isn't reached.")


@dataclass(frozen=True)
class CartLine:
    product_id: int
    quantity: int
    choices: Sequence[ModifierChoice] = ()
    notes: str = ""  # the customer's note for this product, e.g. "no ice"


@dataclass(frozen=True)
class QuotedLine:
    index: int  # position in the cart that was sent
    product_id: int
    quantity: int
    priced: PricedLine | None  # None when the line can't be ordered
    error_code: str | None = None
    error_message: str | None = None


@dataclass(frozen=True)
class CartQuote:
    currency: str
    lines: list[QuotedLine]
    subtotal: Decimal
    delivery_fee: Decimal
    min_order_for_delivery: Decimal  # 0 for pickup
    problems: list[str]

    @property
    def total(self) -> Decimal:
        return self.subtotal + self.delivery_fee

    @property
    def amount_to_minimum(self) -> Decimal:
        """How much more to add for delivery (0 when reached or for pickup)."""
        return max(self.min_order_for_delivery - self.subtotal, ZERO)

    @property
    def can_checkout(self) -> bool:
        return not self.problems


def quote_cart(
    *, store: Store, fulfilment: str, lines: Sequence[CartLine], at: datetime | None = None
) -> CartQuote:
    """
    Price every line against the store's menu and add the delivery fee.
    `store` must come with its opening hours (stores.selectors.store_get).
    """
    menu = store_menu(store=store, product_ids=[line.product_id for line in lines], at=at)

    quoted = []
    for index, line in enumerate(lines):
        try:
            priced = price_line(
                menu=menu, product_id=line.product_id, choices=line.choices, quantity=line.quantity
            )
        except ValidationError as error:
            quoted.append(
                QuotedLine(
                    index=index,
                    product_id=line.product_id,
                    quantity=line.quantity,
                    priced=None,
                    error_code=error.code,
                    error_message=error.messages[0],
                )
            )
        else:
            quoted.append(
                QuotedLine(
                    index=index, product_id=line.product_id, quantity=line.quantity, priced=priced
                )
            )

    subtotal = sum((line.priced.total for line in quoted if line.priced), ZERO)
    is_delivery = fulfilment == Fulfilment.DELIVERY
    quote = CartQuote(
        currency=menu.currency,
        lines=quoted,
        subtotal=subtotal,
        delivery_fee=store.delivery_fee if is_delivery else ZERO,
        min_order_for_delivery=store.min_order_for_delivery if is_delivery else ZERO,
        problems=[],
    )
    quote.problems.extend(_problems(quote, store, is_delivery, at))
    return quote


def _problems(quote: CartQuote, store: Store, is_delivery: bool, at: datetime | None):
    if not quote.lines:
        yield CartProblem.EMPTY
    if any(line.priced is None for line in quote.lines):
        yield CartProblem.UNAVAILABLE_ITEMS
    if not store_status(store, at=at).can_order:
        yield CartProblem.STORE_NOT_OPEN
    if not (store.offers_delivery if is_delivery else store.offers_pickup):
        yield CartProblem.FULFILMENT_UNAVAILABLE
    if is_delivery and quote.amount_to_minimum > 0:
        yield CartProblem.BELOW_MINIMUM
