"""
The checkout quote: the cart's prices (catalog.cart.quote_cart) plus
discounts (a coupon, points) and the points the order will earn. It is
shown on the checkout page as the customer types a coupon or turns on
points, and order_place() uses the same function, so the price shown is the
price charged.

Discounts on items count against the delivery minimum: a €11 cart with a €2
coupon is a €9 order. Free delivery lowers only the fee.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.cart import CartLine, CartProblem, CartQuote, Fulfilment, quote_cart
from apps.loyalty import rules as points_rules
from apps.loyalty.models import PointsProgram
from apps.loyalty.services import account_for, earn_items, item_rules, program_active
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
    points: int = 0  # for points: how many are used


@dataclass(frozen=True)
class PointsInfo:
    """What the checkout page shows about points (only while a program is active)."""

    balance: int | None  # None for guests: they don't earn
    balance_value: Decimal | None
    min_points_to_redeem: int
    redeem_from_amount: Decimal | None  # points usable on items from this amount (None = never)
    redeemable_points: int  # the most points usable on this order (0 = none)
    redeemable_amount: Decimal
    using: bool
    will_earn: int  # when the order is completed
    welcome_bonus: int  # extra with a customer's first completed order


@dataclass(frozen=True)
class CheckoutQuote:
    cart: CartQuote
    discounts: list[Discount] = field(default_factory=list)
    coupon: AppliedCoupon | None = None
    coupon_error: CouponError | None = None
    points: PointsInfo | None = None

    @property
    def points_used(self) -> int:
        return sum(d.points for d in self.discounts)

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
    use_points: bool = False,
    user: User | None = None,
    email: str = "",
    at: datetime | None = None,
) -> CheckoutQuote:
    """
    Price the cart, apply the coupon, then points. A coupon that can't be used
    is reported, not raised. A coupon that doesn't combine with points gives
    way when the customer chooses to use points.
    """
    cart = quote_cart(store=store, fulfilment=fulfilment, lines=lines, at=at)
    coupon, coupon_error = _apply_coupon(cart, coupon_code, store, fulfilment, user, email, at)
    program = program_active()
    if program is None:
        return CheckoutQuote(
            cart=cart, discounts=_coupon_discounts(coupon), coupon=coupon, coupon_error=coupon_error
        )

    account = account_for(user) if user else None
    balance = account.points_balance if account else 0
    usable = points_rules.redeemable(program, balance, _items_after(cart, coupon))
    if use_points and usable.points and coupon and not coupon.coupon.combinable_with_loyalty:
        coupon_error = CouponError(
            "not_combinable",
            _("This coupon can't be combined with points. Turn off points to use it."),
        )
        coupon = None
        usable = points_rules.redeemable(program, balance, _items_after(cart, None))

    discounts = _coupon_discounts(coupon)
    using = bool(use_points and usable.points)
    if using:
        discounts.append(
            Discount(
                source=OrderDiscount.Source.POINTS,
                code="",
                description=_("%(points)s points") % {"points": usable.points},
                amount=usable.amount,
                points=usable.points,
            )
        )
    items_paid = cart.subtotal - sum((d.amount for d in discounts if not d.on_delivery), ZERO)
    info = PointsInfo(
        balance=balance if account else None,
        balance_value=points_rules.points_value(program, balance) if account else None,
        min_points_to_redeem=program.min_points_to_redeem,
        redeem_from_amount=points_rules.redeem_from_amount(program),
        redeemable_points=usable.points,
        redeemable_amount=usable.amount,
        using=using,
        will_earn=points_rules.points_to_earn(
            program,
            items_paid,
            earn_items([(line.product_id, line.quantity) for line in cart.lines if line.priced]),
            item_rules(program),
        ),
        welcome_bonus=_welcome_bonus(program, account),
    )
    return CheckoutQuote(
        cart=cart, discounts=discounts, coupon=coupon, coupon_error=coupon_error, points=info
    )


def _apply_coupon(cart, code, store, fulfilment, user, email, at):
    if not code.strip():
        return None, None
    try:
        applied = coupon_apply(
            code=code,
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
        return None, error
    return applied, None


def _coupon_discounts(coupon: AppliedCoupon | None) -> list[Discount]:
    if coupon is None:
        return []
    return [
        Discount(
            source=OrderDiscount.Source.COUPON,
            code=coupon.code,
            description=f"{coupon.code} · {coupon.coupon.title}",
            amount=coupon.amount,
            on_delivery=coupon.on_delivery,
        )
    ]


def _items_after(cart: CartQuote, coupon: AppliedCoupon | None) -> Decimal:
    """The items' cost after the coupon: what points may pay part of."""
    if coupon is None or coupon.on_delivery:
        return cart.subtotal
    return cart.subtotal - coupon.amount


def _welcome_bonus(program: PointsProgram, account) -> int:
    if account is None or not program.welcome_bonus_points:
        return 0
    already = account.transactions.filter(kind__in=["earn", "welcome"]).exists()
    return 0 if already else program.welcome_bonus_points
