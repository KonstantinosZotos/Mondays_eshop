"""
The checkout quote: the cart's prices (catalog.cart.quote_cart) plus
discounts (a coupon, full stamp cards, points) and the points and stamps
the order will earn. It is shown on the checkout page as the customer types
a coupon or turns on points, and order_place() uses the same function, so
the price shown is the price charged.

Discounts are applied in this order: the automatic discount (an automatic
coupon, e.g. a permanent 10%), the coupon code, stamp card rewards, points.
Each is worked out on the prices left after the ones before, so together
they never take more than an item costs.
The environmental tax inside some prices is never discounted (see
promotions.discounts).
Items made free (free-product coupon, card reward) are taken out one unit at
a time, so a unit can't be free twice and doesn't earn a stamp.

Discounts on items count against the delivery minimum: a €11 cart with a €2
coupon is a €9 order. Free delivery lowers only the fee.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass, field, replace
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.cart import CartLine, CartProblem, CartQuote, Fulfilment, quote_cart
from apps.catalog.models import Product
from apps.loyalty import rules as points_rules
from apps.loyalty import stamp_rules
from apps.loyalty.models import PointsProgram
from apps.loyalty.rules import EarnItem
from apps.loyalty.services import account_for, item_rules, program_active
from apps.loyalty.stamp_services import active_programs, balances, card_rules
from apps.promotions.services import (
    AppliedCoupon,
    CouponError,
    PricedItem,
    automatic_coupon_apply,
    coupon_apply,
    prices_after,
)
from apps.stores.models import Store

from .models import OrderDiscount

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


@dataclass(frozen=True)
class Discount:
    source: str  # OrderDiscount.Source
    code: str  # the coupon code
    description: str
    amount: Decimal
    on_delivery: bool = False
    points: int = 0  # for points: how many are used
    product_id: int | None = None  # the item made free (coupon, card reward)
    stamp_program_id: int | None = None  # for card rewards: which card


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


class Reward:
    """A stamp card's reward on this order."""

    NONE = "none"  # the card isn't full
    APPLIED = "applied"  # full: the item is free on this order
    SAVED = "saved"  # full, but the customer keeps it for later ("not now")
    NO_ITEM = "no_item"  # full, but nothing in the cart can be the reward
    BLOCKED = "blocked"  # full, but the coupon doesn't combine with stamps


@dataclass(frozen=True)
class StampCardInfo:
    program_id: int
    name: str
    stamps: int | None  # None for guests: they don't collect
    stamps_required: int
    will_earn: int
    reward: str  # Reward.*
    reward_amount: Decimal | None = None
    reward_product: str = ""


@dataclass(frozen=True)
class CheckoutQuote:
    cart: CartQuote
    discounts: list[Discount] = field(default_factory=list)
    automatic: AppliedCoupon | None = None  # the automatic discount, if one applies
    coupon: AppliedCoupon | None = None
    coupon_error: CouponError | None = None
    points: PointsInfo | None = None
    stamp_cards: list[StampCardInfo] = field(default_factory=list)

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
    save_stamp_cards: Collection[int] = (),
    user: User | None = None,
    email: str = "",
    at: datetime | None = None,
) -> CheckoutQuote:
    """
    Price the cart, then apply the coupon, full stamp cards (unless the
    customer saves them for later) and points. A coupon that can't be used is
    reported, not raised. A coupon that doesn't combine with loyalty gives
    way when the customer turns on points, and blocks card rewards otherwise.
    """
    cart = quote_cart(store=store, fulfilment=fulfilment, lines=lines, at=at)
    items = _priced_items(cart)
    fee = cart.delivery_fee if fulfilment == Fulfilment.DELIVERY else ZERO
    automatic = automatic_coupon_apply(
        store=store,
        fulfilment=fulfilment,
        items=items,
        subtotal=cart.subtotal,
        delivery_fee=fee,
        user=user,
        email=email,
        now=at,
    )
    after_automatic = prices_after(automatic, items) if automatic else items
    fee_left = ZERO if automatic and automatic.on_delivery else fee
    coupon, coupon_error = _apply_coupon(
        cart, after_automatic, fee_left, coupon_code, store, fulfilment, user, email, at
    )
    program = program_active()
    account = account_for(user) if user and program else None
    balance = account.points_balance if account else 0

    # Turning on points is an explicit choice: a coupon that doesn't combine gives way.
    if program and use_points and coupon and not coupon.coupon.combinable_with_loyalty:
        if points_rules.redeemable(
            program, balance, _items_after(cart, _coupon_discounts(automatic, coupon))
        ).points:
            coupon_error = CouponError(
                "not_combinable",
                _("This coupon can't be combined with points. Turn off points to use it."),
            )
            coupon = None
    # ...and so does an automatic discount that doesn't combine with loyalty.
    if program and use_points and automatic and not automatic.coupon.combinable_with_loyalty:
        if points_rules.redeemable(program, balance, cart.subtotal).points:
            automatic = None
            after_automatic = items

    discounts = _coupon_discounts(automatic, coupon)
    after_coupon = prices_after(coupon, after_automatic) if coupon else after_automatic
    units = _units(cart, after_coupon)
    paid = units
    if coupon and coupon.free_product_id:
        paid = _without_cheapest(paid, coupon.free_product_id)

    blocked = any(
        applied is not None and not applied.coupon.combinable_with_loyalty
        for applied in (automatic, coupon)
    )
    stamp_cards, card_discounts = _stamp_cards(user, paid, blocked, save_stamp_cards, at)
    discounts += card_discounts

    if program is None:
        return CheckoutQuote(
            cart=cart,
            discounts=discounts,
            automatic=automatic,
            coupon=coupon,
            coupon_error=coupon_error,
            stamp_cards=stamp_cards,
        )

    usable = points_rules.redeemable(program, balance, _items_after(cart, discounts))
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
    info = PointsInfo(
        balance=balance if account else None,
        balance_value=points_rules.usable_value(program, balance) if account else None,
        min_points_to_redeem=program.min_points_to_redeem,
        redeem_from_amount=points_rules.redeem_from_amount(program),
        redeemable_points=usable.points,
        redeemable_amount=usable.amount,
        using=using,
        will_earn=points_rules.points_to_earn(
            program,
            _items_after(cart, discounts),
            [EarnItem(u.product_id, u.category_id, 1) for u in units],
            item_rules(program),
        ),
        welcome_bonus=_welcome_bonus(program, account),
    )
    return CheckoutQuote(
        cart=cart,
        discounts=discounts,
        automatic=automatic,
        coupon=coupon,
        coupon_error=coupon_error,
        points=info,
        stamp_cards=stamp_cards,
    )


def _stamp_cards(
    user: User | None,
    paid: list[stamp_rules.Unit],
    blocked: bool,
    save: Collection[int],
    at: datetime | None,
) -> tuple[list[StampCardInfo], list[Discount]]:
    """Each running card: its stamps and whether its reward applies to this order."""
    programs = active_programs(at)
    stamps = balances(user, programs) if user and programs else {}
    rules_by_program = {program.pk: card_rules(program) for program in programs}
    infos, discounts = [], []
    for program in programs:
        rules = rules_by_program[program.pk]
        count = stamps.get(program.pk) if user else None
        reward, amount, product = Reward.NONE, None, ""
        if count is not None and count >= program.stamps_required:
            unit = stamp_rules.reward_unit(rules, paid)
            if unit is None:
                reward = Reward.NO_ITEM
            else:
                amount = stamp_rules.reward_amount(rules, unit).quantize(CENT, ROUND_HALF_UP)
                product = unit.name
                if blocked:
                    reward = Reward.BLOCKED
                elif program.pk in save:
                    reward = Reward.SAVED
                else:
                    reward = Reward.APPLIED
                    paid = stamp_rules.without(paid, unit)
                    discounts.append(
                        Discount(
                            source=OrderDiscount.Source.STAMP_REWARD,
                            code="",
                            description=f"{program.name}: {unit.name}",
                            amount=amount,
                            product_id=unit.product_id,
                            stamp_program_id=program.pk,
                        )
                    )
        infos.append(
            StampCardInfo(
                program_id=program.pk,
                name=program.name,
                stamps=count,
                stamps_required=program.stamps_required,
                will_earn=0,  # filled in below, once every free unit is known
                reward=reward,
                reward_amount=amount,
                reward_product=product,
            )
        )
    # Only paid units earn stamps: the coupon's and the cards' free items are out by now.
    infos = [
        replace(info, will_earn=stamp_rules.stamps_to_earn(rules_by_program[info.program_id], paid))
        for info in infos
    ]
    return infos, discounts


def _priced_items(cart: CartQuote) -> list[PricedItem]:
    """The cart's priced lines, with the environmental tax inside each price (one query)."""
    priced = [line for line in cart.lines if line.priced]
    taxed = set(
        Product.objects.filter(
            pk__in=[line.product_id for line in priced], includes_environmental_tax=True
        ).values_list("pk", flat=True)
    )
    return [
        PricedItem(
            line.product_id,
            line.priced.unit_price,
            line.priced.quantity,
            fee=settings.ENVIRONMENTAL_TAX if line.product_id in taxed else ZERO,
        )
        for line in priced
    ]


def _units(cart: CartQuote, items: Sequence[PricedItem]) -> list[stamp_rules.Unit]:
    """
    The cart's priced lines as single units, at the prices left after the
    automatic discount and the coupon (items, in the same order), with each
    product's category (one query).
    """
    priced = [line for line in cart.lines if line.priced]
    categories = dict(
        Product.objects.filter(pk__in=[line.product_id for line in priced]).values_list(
            "pk", "category_id"
        )
    )
    return stamp_rules.units_of(
        [
            (
                line.product_id,
                categories.get(line.product_id, 0),
                item.unit_price,
                line.priced.quantity,
                line.priced.name,
            )
            for line, item in zip(priced, items, strict=True)
        ]
    )


def _without_cheapest(
    units: list[stamp_rules.Unit], product_id: int | None
) -> list[stamp_rules.Unit]:
    """Take out the cheapest unit of a product (the one a discount made free)."""
    free = min(
        (u for u in units if u.product_id == product_id), key=lambda u: u.price, default=None
    )
    return stamp_rules.without(units, free) if free else units


def _apply_coupon(cart, items, delivery_fee, code, store, fulfilment, user, email, at):
    """The coupon code, worked out on the prices left after the automatic discount."""
    if not code.strip():
        return None, None
    try:
        applied = coupon_apply(
            code=code,
            store=store,
            fulfilment=fulfilment,
            items=items,
            subtotal=cart.subtotal,  # its minimum is checked before discounts
            delivery_fee=delivery_fee,
            user=user,
            email=email,
            now=at,
        )
    except CouponError as error:
        return None, error
    return applied, None


def _coupon_discounts(
    automatic: AppliedCoupon | None, coupon: AppliedCoupon | None
) -> list[Discount]:
    discounts = []
    if automatic is not None:
        discounts.append(
            Discount(
                source=OrderDiscount.Source.AUTOMATIC,
                code="",
                description=automatic.coupon.title,
                amount=automatic.amount,
                on_delivery=automatic.on_delivery,
            )
        )
    if coupon is not None:
        discounts.append(
            Discount(
                source=OrderDiscount.Source.COUPON,
                code=coupon.code,
                description=f"{coupon.code} · {coupon.coupon.title}",
                amount=coupon.amount,
                on_delivery=coupon.on_delivery,
                product_id=coupon.free_product_id,
            )
        )
    return discounts


def _items_after(cart: CartQuote, discounts: list[Discount]) -> Decimal:
    """The items' cost after these discounts (not free delivery): what points may pay."""
    return cart.subtotal - sum((d.amount for d in discounts if not d.on_delivery), ZERO)


def _welcome_bonus(program: PointsProgram, account) -> int:
    if account is None or not program.welcome_bonus_points:
        return 0
    already = account.transactions.filter(kind__in=["earn", "welcome"]).exists()
    return 0 if already else program.welcome_bonus_points
