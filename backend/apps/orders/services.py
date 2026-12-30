"""
Placing orders.

order_place() never trusts prices or availability sent by the app: it prices
the cart again on the server (catalog.cart.quote_cart, the same function the
cart uses), checks the delivery address against the store's zones, and saves
a snapshot of everything in one transaction.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from django.conf import settings
from django.contrib.gis.geos import Point
from django.db import IntegrityError, connection, transaction
from django.db.models import Q
from django.utils import timezone, translation
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.accounts.services import address_create
from apps.catalog.cart import CartLine, Fulfilment
from apps.catalog.pricing import PricedModifier
from apps.loyalty.models import StampCardProgram
from apps.loyalty.services import PointsError, points_redeem
from apps.loyalty.stamp_services import StampsError, stamps_redeem
from apps.promotions.services import AppliedCoupon, CouponError, coupon_redeem
from apps.stores.models import Store
from apps.stores.selectors import store_delivers_to

from .models import (
    PAYMENT_METHODS_FOR,
    BlockedCustomer,
    Channel,
    Order,
    OrderDiscount,
    OrderEvent,
    OrderItem,
    OrderItemModifier,
    OrderStatus,
)
from .quote import CheckoutQuote, checkout_quote
from .signals import order_placed
from .tasks import accept_order_automatically, expire_order_if_pending

# --- Input --------------------------------------------------------------------------


@dataclass(frozen=True)
class Customer:
    name: str
    email: str
    phone: str


@dataclass(frozen=True)
class DeliveryAddress:
    street: str
    street_number: str
    floor: str
    doorbell_name: str
    city: str
    postal_code: str
    latitude: float
    longitude: float
    notes: str = ""


@dataclass(frozen=True)
class Checkout:
    """Everything the customer submitted at checkout (prices are not part of it)."""

    idempotency_key: str
    store: Store  # with opening hours (stores.selectors.store_get)
    fulfilment: str
    payment_method: str
    customer: Customer
    lines: list[CartLine]
    language: str
    user: User | None = None
    delivery: DeliveryAddress | None = None
    notes: str = ""
    save_address: bool = False  # logged-in customers: add the delivery address to their account
    coupon_code: str = ""
    use_points: bool = False  # logged-in customers: pay part with points
    save_stamp_cards: tuple[int, ...] = ()  # full cards the customer keeps for later
    channel: str = Channel.WEBSITE  # website or the mobile app


class CheckoutError(Exception):
    """The order can't be placed. `code` says why; the app shows `message`."""

    def __init__(self, code: str, message: str, *, problems=(), line_errors=()) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.problems = list(problems)  # cart problems, e.g. ["below_minimum"]
        self.line_errors = list(line_errors)  # [{"index", "code", "message"}]


# --- Placing an order ------------------------------------------------------------------


def order_place(*, checkout: Checkout, now: datetime | None = None) -> tuple[Order, bool]:
    """
    Create the order, or return the one already created with this idempotency
    key (a double click or a network retry). Returns (order, created).
    """
    existing = Order.objects.filter(idempotency_key=checkout.idempotency_key).first()
    if existing:
        return existing, False

    now = now or timezone.now()
    _check_customer(checkout)
    _check_fulfilment(checkout)
    # Checked in the customer's language, so error messages are in their language...
    _quote_or_error(checkout, now)
    # ...but saved in Greek: stores (and xqpos) always see the Greek names.
    with translation.override(settings.LANGUAGE_CODE):
        quote = _quote_or_error(checkout, now)

    try:
        with transaction.atomic():
            order = _create_order(checkout, quote, now)
            for applied in (quote.automatic, quote.coupon):
                if applied:
                    _redeem_coupon(checkout, applied, order)
            if quote.points_used:
                _redeem_points(checkout, quote, order)
            _redeem_stamp_cards(checkout, quote, order)
    except IntegrityError:
        # The same checkout arrived twice at the same moment; the other request won.
        return Order.objects.get(idempotency_key=checkout.idempotency_key), False

    transaction.on_commit(lambda: _after_placing(order))
    return order, True


def _after_placing(order: Order) -> None:
    # If the store hasn't answered by accept_by, the worker cancels the order.
    expire_order_if_pending.using(run_after=order.accept_by).enqueue(order.id)
    order_placed.send(sender=Order, order=order)
    # After order_placed, so the "order received" email is queued before "accepted".
    if order.store.auto_accept:
        accept_order_automatically.enqueue(order.id)


def _quote_or_error(checkout: Checkout, now: datetime) -> CheckoutQuote:
    """The server's price for the cart, or CheckoutError if it can't be ordered."""
    quote = checkout_quote(
        store=checkout.store,
        fulfilment=checkout.fulfilment,
        lines=checkout.lines,
        coupon_code=checkout.coupon_code,
        use_points=checkout.use_points and checkout.user is not None,
        save_stamp_cards=checkout.save_stamp_cards,
        user=checkout.user,
        email=_customer_email(checkout),
        at=now,
    )
    if quote.coupon_error:
        raise CheckoutError("coupon_invalid", quote.coupon_error.message)
    if not quote.can_checkout:
        raise CheckoutError(
            "cart_not_orderable",
            _("Your cart can't be ordered as it is. Please check it and try again."),
            problems=quote.problems,
            line_errors=[
                {"index": line.index, "code": line.error_code, "message": line.error_message}
                for line in quote.lines
                if line.priced is None
            ],
        )
    return quote


def _redeem_coupon(checkout: Checkout, applied: AppliedCoupon, order: Order) -> None:
    """
    Save a coupon's use (the code's, or the automatic discount's, so its limits
    count too); if the last use went meanwhile, nothing is saved.
    """
    try:
        coupon_redeem(applied=applied, order=order, user=checkout.user, email=order.customer_email)
    except CouponError as error:
        raise CheckoutError("coupon_invalid", error.message) from error


def _redeem_points(checkout: Checkout, quote: CheckoutQuote, order: Order) -> None:
    try:
        points_redeem(user=checkout.user, order=order, points=quote.points_used)
    except PointsError as error:
        raise CheckoutError("points_changed", str(error)) from error


def _redeem_stamp_cards(checkout: Checkout, quote: CheckoutQuote, order: Order) -> None:
    for discount in quote.discounts:
        if discount.stamp_program_id is None:
            continue
        program = StampCardProgram.objects.get(pk=discount.stamp_program_id)
        try:
            stamps_redeem(user=checkout.user, program=program, order=order)
        except StampsError as error:
            raise CheckoutError("stamps_changed", str(error)) from error


def _customer_email(checkout: Checkout) -> str:
    # Logged-in customers always use their account's (verified) email.
    return checkout.user.email if checkout.user else checkout.customer.email


# At most this many orders waiting for the store's answer per phone or email:
# enough for a real customer, a wall for a script (see protection.py).
MAX_PENDING_PER_CUSTOMER = 2


def _check_customer(checkout: Checkout) -> None:
    """Refuse blocked customers, and new orders while too many are waiting."""
    phone, email = checkout.customer.phone, _customer_email(checkout)
    # Empty values never match (a block list entry may have only a phone or an email).
    blocked = Q(pk__in=[])
    same_customer = Q(pk__in=[])
    if phone:
        blocked |= Q(phone=phone)
        same_customer |= Q(customer_phone=phone)
    if email:
        blocked |= Q(email__iexact=email)
        same_customer |= Q(customer_email__iexact=email)
    if BlockedCustomer.objects.filter(blocked).exists():
        raise CheckoutError(
            "customer_blocked", _("We can't accept this order online. Please call the store.")
        )
    pending = Order.objects.filter(same_customer, status=OrderStatus.PENDING).count()
    if pending >= MAX_PENDING_PER_CUSTOMER:
        raise CheckoutError(
            "too_many_pending",
            _(
                "You already have orders waiting for the store's answer. Please wait for "
                "them to be answered before ordering again."
            ),
        )


def _check_fulfilment(checkout: Checkout) -> None:
    if checkout.payment_method not in PAYMENT_METHODS_FOR[checkout.fulfilment]:
        raise CheckoutError(
            "payment_method_not_allowed", _("This payment method isn't available for this order.")
        )
    if checkout.fulfilment == Fulfilment.DELIVERY:
        address = checkout.delivery
        if address is None:
            raise CheckoutError("delivery_address_required", _("Please add a delivery address."))
        if not store_delivers_to(
            store=checkout.store, latitude=address.latitude, longitude=address.longitude
        ):
            raise CheckoutError(
                "outside_delivery_zone", _("This store doesn't deliver to this address.")
            )


def _create_order(checkout: Checkout, quote: CheckoutQuote, now: datetime) -> Order:
    address = checkout.delivery or _NO_ADDRESS
    customer = checkout.customer
    order = Order.objects.create(
        number=_next_order_number(),
        idempotency_key=checkout.idempotency_key,
        user=checkout.user,
        store=checkout.store,
        fulfilment=checkout.fulfilment,
        channel=checkout.channel,
        language=checkout.language,
        customer_name=customer.name,
        customer_email=_customer_email(checkout),
        customer_phone=customer.phone,
        delivery_street=address.street,
        delivery_street_number=address.street_number,
        delivery_floor=address.floor,
        delivery_doorbell_name=address.doorbell_name,
        delivery_city=address.city,
        delivery_postal_code=address.postal_code,
        delivery_notes=address.notes,
        delivery_location=(
            Point(address.longitude, address.latitude, srid=4326) if checkout.delivery else None
        ),
        customer_notes=checkout.notes,
        placed_at=now,
        accept_by=now + timedelta(minutes=settings.ORDER_ACCEPT_MINUTES),
        currency=quote.currency,
        subtotal=quote.subtotal,
        discount_total=quote.discount_total,
        delivery_fee=quote.delivery_fee,
        total=quote.total,
        payment_method=checkout.payment_method,
    )
    for line in quote.lines:
        priced = line.priced
        item = OrderItem.objects.create(
            order=order,
            product_id=priced.product_id,
            product_sku=priced.sku,
            product_name=priced.name,
            unit_price=priced.unit_price,
            quantity=priced.quantity,
            vat_rate=priced.vat_rate,
            line_total=priced.total,
            notes=checkout.lines[line.index].notes,
        )
        _save_modifiers(item, priced.modifiers, parent=None)
    for discount in quote.discounts:
        OrderDiscount.objects.create(
            order=order,
            source=discount.source,
            code=discount.code,
            description=discount.description,
            amount=discount.amount,
            applies_to_delivery=discount.on_delivery,
            product_id=discount.product_id,
        )
    OrderEvent.objects.create(
        order=order, event_type=OrderEvent.Type.PLACED, to_status=OrderStatus.PENDING
    )
    if checkout.save_address and checkout.user and checkout.delivery:
        _save_delivery_address(checkout.user, checkout.delivery)
    return order


def _save_delivery_address(user: User, address: DeliveryAddress) -> None:
    """Add the address to the customer's account (same transaction as the order)."""
    already_saved = user.addresses.filter(
        street__iexact=address.street,
        street_number__iexact=address.street_number,
        postal_code=address.postal_code,
    ).exists()
    if already_saved:
        return
    address_create(
        user=user,
        data={
            "street": address.street,
            "street_number": address.street_number,
            "floor": address.floor,
            "doorbell_name": address.doorbell_name,
            "city": address.city,
            "postal_code": address.postal_code,
            "notes": address.notes,
        },
        latitude=address.latitude,
        longitude=address.longitude,
    )


def _save_modifiers(item: OrderItem, modifiers, *, parent: OrderItemModifier | None) -> None:
    modifier: PricedModifier
    for modifier in modifiers:
        saved = OrderItemModifier.objects.create(
            order_item=item,
            parent=parent,
            modifier_id=modifier.modifier_id,
            modifier_sku=modifier.sku,
            group_name=modifier.group_name,
            modifier_name=modifier.name,
            price=modifier.price,
        )
        _save_modifiers(item, modifier.children, parent=saved)


def _next_order_number() -> str:
    """The next value of the database sequence (see the migration): 100001, 100002..."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('orders_order_number_seq')")
        return str(cursor.fetchone()[0])


@dataclass(frozen=True)
class _NoAddress:
    street: str = ""
    street_number: str = ""
    floor: str = ""
    doorbell_name: str = ""
    city: str = ""
    postal_code: str = ""
    notes: str = ""


_NO_ADDRESS = _NoAddress()  # pickup orders keep the address fields empty
