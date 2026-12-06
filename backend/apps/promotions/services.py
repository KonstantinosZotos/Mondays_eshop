"""
Using coupons: checking whether a customer may use one on a cart
(coupon_apply), saving the use with the order (coupon_redeem), and giving
it back if the order fails (redemptions_void_for_order).

The orders module calls these during checkout; prices always come from the
server's cart quote, never from the app.
"""

from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import datetime
from decimal import Decimal

from django.db.models import Q
from django.utils import formats, timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.models import Product
from apps.stores.models import Store

from .discounts import ZERO, CartItem, CouponRules, discount_amount, free_unit, items_after
from .models import Coupon, CouponRedemption, DiscountType

# Statuses of orders that never happened: their coupon uses don't count, and
# they don't count as a "previous order" for first-order coupons.
FAILED_ORDER_STATUSES = ("rejected", "not_responded", "cancelled")


class CouponError(Exception):
    """The coupon can't be used. `code` says why; the app shows `message`."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class AppliedCoupon:
    coupon: Coupon
    amount: Decimal
    on_delivery: bool  # True for free delivery: it lowers the fee, not the items
    free_product_id: int | None = None  # free-product coupons: the item made free

    @property
    def code(self) -> str:
        return self.coupon.code


@dataclass(frozen=True)
class PricedItem:
    """A priced cart line, as the orders module passes it in."""

    product_id: int
    unit_price: Decimal
    quantity: int
    fee: Decimal = ZERO  # environmental tax inside unit_price, per unit (never discounted)


def coupon_apply(
    *,
    code: str,
    store: Store,
    fulfilment: str,
    items: Sequence[PricedItem],
    subtotal: Decimal,
    delivery_fee: Decimal,
    user: User | None,
    email: str = "",
    now: datetime | None = None,
) -> AppliedCoupon:
    """The coupon and its discount on this cart, or CouponError explaining why not."""
    now = now or timezone.now()
    coupon = (
        # Automatic coupons apply by themselves; typing their code must not add them twice.
        Coupon.objects.filter(code__iexact=code.strip(), is_active=True, is_automatic=False)
        .prefetch_related("stores", "products", "categories")
        .first()
    )
    if coupon is None:
        raise CouponError("not_found", _("This coupon doesn't exist."))
    return _applied(coupon, store, fulfilment, items, subtotal, delivery_fee, user, email, now)


def automatic_coupon_apply(
    *,
    store: Store,
    fulfilment: str,
    items: Sequence[PricedItem],
    subtotal: Decimal,
    delivery_fee: Decimal,
    user: User | None,
    email: str = "",
    now: datetime | None = None,
) -> AppliedCoupon | None:
    """The biggest automatic coupon this cart qualifies for, or None."""
    now = now or timezone.now()
    best = None
    for coupon in Coupon.objects.filter(is_active=True, is_automatic=True).prefetch_related(
        "stores", "products", "categories"
    ):
        try:
            applied = _applied(
                coupon, store, fulfilment, items, subtotal, delivery_fee, user, email, now
            )
        except CouponError:
            continue  # its conditions aren't met: it simply doesn't apply
        if best is None or applied.amount > best.amount:
            best = applied
    return best


def prices_after(applied: AppliedCoupon, items: Sequence[PricedItem]) -> list[PricedItem]:
    """
    The items with a percentage or amount coupon taken off their prices: what a
    coupon code (after the automatic discount) and card rewards are worked out on.
    Free delivery leaves the items as they are.
    """
    coupon = applied.coupon
    if coupon.discount_type not in (DiscountType.PERCENTAGE, DiscountType.FIXED_AMOUNT):
        return list(items)
    after = items_after(_rules(coupon), _cart_items(coupon, items), applied.amount)
    return [
        replace(item, unit_price=reduced.unit_price)
        for item, reduced in zip(items, after, strict=True)
    ]


def _applied(
    coupon: Coupon,
    store: Store,
    fulfilment: str,
    items: Sequence[PricedItem],
    subtotal: Decimal,
    delivery_fee: Decimal,
    user: User | None,
    email: str,
    now: datetime,
) -> AppliedCoupon:
    """The coupon's discount on this cart, after checking every condition."""
    _check_dates(coupon, now)
    _check_store_and_fulfilment(coupon, store, fulfilment)
    _check_customer(coupon, user, email)
    if subtotal < coupon.min_order_total:
        raise CouponError(
            "below_minimum",
            _("This coupon is for orders of %(amount)s or more.")
            % {"amount": _euros(coupon.min_order_total)},
        )

    rules, cart_items = _rules(coupon), _cart_items(coupon, items)
    amount = discount_amount(rules, cart_items, delivery_fee)
    if amount <= ZERO:
        raise CouponError(*_nothing_qualifies(coupon))
    unit = (
        free_unit(rules, cart_items) if coupon.discount_type == DiscountType.FREE_PRODUCT else None
    )
    return AppliedCoupon(
        coupon=coupon,
        amount=amount,
        on_delivery=coupon.discount_type == DiscountType.FREE_DELIVERY,
        free_product_id=unit.product_id if unit else None,
    )


def coupon_redeem(*, applied: AppliedCoupon, order, user: User | None, email: str) -> None:
    """
    Save the coupon's use with the order. Call inside the order's transaction.

    The coupon row is locked while its uses are counted again, so two
    customers taking the last use at the same moment can't both get it.
    """
    coupon = Coupon.objects.select_for_update().get(pk=applied.coupon.pk)
    _check_customer(coupon, user, email)
    CouponRedemption.objects.create(
        coupon=coupon,
        order=order,
        user=user,
        customer_email=email,
        discount_amount=applied.amount,
    )


def redemptions_void_for_order(*, order) -> int:
    """The order failed: its coupon use no longer counts (the customer can use it again)."""
    return CouponRedemption.objects.filter(order=order, is_void=False).update(is_void=True)


# --- Checks ------------------------------------------------------------------------------


def _check_dates(coupon: Coupon, now: datetime) -> None:
    if coupon.valid_from and now < coupon.valid_from:
        raise CouponError("not_started", _("This coupon isn't valid yet."))
    if coupon.valid_until and now >= coupon.valid_until:
        raise CouponError("expired", _("This coupon has expired."))


def _check_store_and_fulfilment(coupon: Coupon, store: Store, fulfilment: str) -> None:
    stores = coupon.stores.all()
    if stores and store not in stores:
        raise CouponError("wrong_store", _("This coupon isn't valid at this store."))
    if coupon.fulfilment != "any" and coupon.fulfilment != fulfilment:
        message = (
            _("This coupon is for delivery orders only.")
            if coupon.fulfilment == "delivery"
            else _("This coupon is for pickup orders only.")
        )
        raise CouponError("wrong_fulfilment", message)


def _check_customer(coupon: Coupon, user: User | None, email: str) -> None:
    """Login, usage limits and first order. Guests are checked by email once they give it."""
    if user is None and not coupon.allow_guests:
        raise CouponError("login_required", _("Please log in to use this coupon."))
    uses = coupon.redemptions.filter(is_void=False)
    if coupon.usage_limit_total is not None and uses.count() >= coupon.usage_limit_total:
        raise CouponError("used_up", _("This coupon has been used up."))

    customer = _customer_filter(user, email)
    if customer is None:
        return  # a guest who hasn't typed their email yet: checked again at checkout
    limit = coupon.usage_limit_per_customer
    if limit is not None and uses.filter(customer).count() >= limit:
        raise CouponError("already_used", _("You have already used this coupon."))
    if coupon.first_order_only and _has_previous_orders(customer):
        raise CouponError("first_order_only", _("This coupon is for your first order only."))


def _customer_filter(user: User | None, email: str) -> Q | None:
    if user is not None:
        return Q(user=user) | Q(customer_email__iexact=user.email)
    if email:
        return Q(customer_email__iexact=email)
    return None


def _has_previous_orders(customer: Q) -> bool:
    from apps.orders.models import Order  # orders imports this module

    return Order.objects.filter(customer).exclude(status__in=FAILED_ORDER_STATUSES).exists()


# --- Amounts -------------------------------------------------------------------------------


def _rules(coupon: Coupon) -> CouponRules:
    return CouponRules(
        discount_type=coupon.discount_type,
        value=coupon.value,
        max_discount=coupon.max_discount,
        product_ids={product.pk for product in coupon.products.all()},
        category_ids={category.pk for category in coupon.categories.all()},
    )


def _cart_items(coupon: Coupon, items: Sequence[PricedItem]) -> list[CartItem]:
    categories = {}
    if coupon.categories.all():
        categories = dict(
            Product.objects.filter(pk__in=[i.product_id for i in items]).values_list(
                "pk", "category_id"
            )
        )
    return [
        CartItem(
            product_id=item.product_id,
            category_id=categories.get(item.product_id, 0),
            unit_price=item.unit_price,
            quantity=item.quantity,
            fee=item.fee,
        )
        for item in items
    ]


def _nothing_qualifies(coupon: Coupon) -> tuple[str, str]:
    if coupon.discount_type == DiscountType.FREE_PRODUCT:
        # "Freddo Espresso, Cappuccino or anything from Coffee"
        names = [p.name for p in coupon.products.all()] + [c.name for c in coupon.categories.all()]
        return (
            "add_free_product",
            _("Add one of these to your cart to get it free: %(items)s.")
            % {"items": ", ".join(names)},
        )
    if coupon.discount_type == DiscountType.FREE_DELIVERY:
        return "no_delivery_fee", _("This order has no delivery fee.")
    return "no_matching_items", _("This coupon isn't valid for the items in your cart.")


def _euros(amount: Decimal) -> str:
    return f"{formats.number_format(amount, 2, use_l10n=True)} €"
