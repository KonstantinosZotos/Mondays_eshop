"""
The checkout quote: the cart's prices (catalog.cart.quote_cart) plus
discounts. It is shown on the checkout page as the customer types a coupon,
and order_place() uses the same function, so the price shown is the price
charged.

Discounts on items count against the delivery minimum: a €11 cart with a €2
coupon is a €9 order. Free delivery lowers only the fee.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from apps.accounts.models import User
from apps.catalog.cart import CartLine, CartProblem, CartQuote, Fulfilment, quote_cart
from apps.promotions.services import AppliedCoupon, CouponError, PricedItem, coupon_apply
from apps.stores.models import Store

from .models import OrderDiscount

ZERO = Decimal("0.00")


@dataclass(frozen=True)
class Discount:
    source: str  # OrderDiscount.Source
    code: str  # the coupon code
    description: str
    amount: Decimal
    on_delivery: bool = False


@dataclass(frozen=True)
class CheckoutQuote:
    cart: CartQuote
    discounts: list[Discount] = field(default_factory=list)
    coupon: AppliedCoupon | None = None
    coupon_error: CouponError | None = None

    # The cart's own numbers
    @property
    def currency(self) -> str:
        return self.cart.currency

    @property
    def lines(self):
        return self.cart.lines

    @property
    def subtotal(self) -> Decimal:
        return self.cart.subtotal

    @property
    def delivery_fee(self) -> Decimal:
        return self.cart.delivery_fee

    @property
    def min_order_for_delivery(self) -> Decimal:
        return self.cart.min_order_for_delivery

    # With discounts
    @property
    def discount_total(self) -> Decimal:
        return sum((d.amount for d in self.discounts), ZERO)

    @property
    def total(self) -> Decimal:
        return self.subtotal + self.delivery_fee - self.discount_total

    @property
    def amount_to_minimum(self) -> Decimal:
        items_discount = sum((d.amount for d in self.discounts if not d.on_delivery), ZERO)
        return max(self.min_order_for_delivery - (self.subtotal - items_discount), ZERO)

    @property
    def problems(self) -> list[str]:
        problems = [p for p in self.cart.problems if p != CartProblem.BELOW_MINIMUM]
        if self.amount_to_minimum > 0:  # 0 for pickup
            problems.append(CartProblem.BELOW_MINIMUM)
        return problems

    @property
    def can_checkout(self) -> bool:
        return not self.problems


def checkout_quote(
    *,
    store: Store,
    fulfilment: str,
    lines: Sequence[CartLine],
    coupon_code: str = "",
    user: User | None = None,
    email: str = "",
    at: datetime | None = None,
) -> CheckoutQuote:
    """Price the cart and apply the coupon. A coupon that can't be used is reported, not raised."""
    cart = quote_cart(store=store, fulfilment=fulfilment, lines=lines, at=at)
    if not coupon_code.strip():
        return CheckoutQuote(cart=cart)

    try:
        applied = coupon_apply(
            code=coupon_code,
            store=store,
            fulfilment=fulfilment,
            items=[
                PricedItem(line.product_id, line.priced.unit_price, line.priced.quantity)
                for line in cart.lines
                if line.priced
            ],
            subtotal=cart.subtotal,
            delivery_fee=cart.delivery_fee if fulfilment == Fulfilment.DELIVERY else ZERO,
            user=user,
            email=email,
            now=at,
        )
    except CouponError as error:
        return CheckoutQuote(cart=cart, coupon_error=error)

    discount = Discount(
        source=OrderDiscount.Source.COUPON,
        code=applied.code,
        description=f"{applied.code} · {applied.coupon.title}",
        amount=applied.amount,
        on_delivery=applied.on_delivery,
    )
    return CheckoutQuote(cart=cart, discounts=[discount], coupon=applied)
