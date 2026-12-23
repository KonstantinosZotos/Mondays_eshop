"""
Orders. An order keeps a COPY (snapshot) of everything it was sold with:
product names, xqpos codes, VAT and prices, the customer's details and the
delivery address. Changing the menu or a customer's profile later must never
change past orders or receipts.

Status flow (see docs/architecture/database-design.md):

    pending -> accepted -> ready (pickup) / out_for_delivery (delivery) -> completed
    pending -> rejected | not_responded (no answer in 10 min) | cancelled
"""

import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _
from phonenumber_field.modelfields import PhoneNumberField

from apps.catalog.cart import Fulfilment
from apps.catalog.models import Modifier, Product
from apps.core.models import TimeStampedModel
from apps.stores.models import Store


class OrderStatus(models.TextChoices):
    PENDING = "pending", _("Waiting for the store")
    ACCEPTED = "accepted", _("Accepted")
    READY = "ready", _("Ready for pickup")
    OUT_FOR_DELIVERY = "out_for_delivery", _("Out for delivery")
    COMPLETED = "completed", _("Completed")
    REJECTED = "rejected", _("Rejected")
    NOT_RESPONDED = "not_responded", _("Store did not respond")
    CANCELLED = "cancelled", _("Cancelled")


class PaymentMethod(models.TextChoices):
    CASH = "cash", _("Cash")
    CARD_ON_DELIVERY = "card_on_delivery", _("Card on delivery")
    PAY_AT_STORE = "pay_at_store", _("Pay at the store")
    # CARD_ONLINE comes with online payments.


# Which payment methods each way of ordering accepts.
PAYMENT_METHODS_FOR = {
    Fulfilment.DELIVERY: [PaymentMethod.CASH, PaymentMethod.CARD_ON_DELIVERY],
    Fulfilment.PICKUP: [PaymentMethod.PAY_AT_STORE],
}


class Channel(models.TextChoices):
    """Where the order was placed. Orders from before this was recorded count as website."""

    WEBSITE = "website", _("Website")
    APP = "app", _("Mobile app")


class PaymentStatus(models.TextChoices):
    PENDING = "pending", _("Pending")
    PAID = "paid", _("Paid")
    FAILED = "failed", _("Failed")
    REFUNDED = "refunded", _("Refunded")


def money_field(verbose_name: str, **kwargs) -> models.DecimalField:
    return models.DecimalField(verbose_name, max_digits=10, decimal_places=2, **kwargs)


class Order(TimeStampedModel):
    # Identifiers
    public_id = models.UUIDField(
        _("tracking ID"),
        default=uuid.uuid4,
        unique=True,
        editable=False,
        help_text=_("In tracking links: long and random, so links can't be guessed."),
    )
    number = models.CharField(
        _("order number"),
        max_length=12,
        unique=True,
        editable=False,
        help_text=_("Short number for people: 100245. From a database sequence."),
    )
    idempotency_key = models.CharField(
        _("idempotency key"),
        max_length=64,
        unique=True,
        editable=False,
        help_text=_("Sent by the app with each checkout, so a double click creates one order."),
    )

    # Who and where
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
        verbose_name=_("customer account"),
        help_text=_("Empty for guests."),
    )
    store = models.ForeignKey(
        Store, on_delete=models.PROTECT, related_name="orders", verbose_name=_("store")
    )
    fulfilment = models.CharField(_("fulfilment"), max_length=10, choices=Fulfilment.choices)
    channel = models.CharField(
        _("channel"), max_length=10, choices=Channel.choices, default=Channel.WEBSITE
    )
    status = models.CharField(
        _("status"),
        max_length=20,
        choices=OrderStatus.choices,
        default=OrderStatus.PENDING,
        db_index=True,
    )
    language = models.CharField(_("language"), max_length=5, choices=settings.LANGUAGES)

    # Customer snapshot (also for guests)
    customer_name = models.CharField(_("customer name"), max_length=150)
    customer_email = models.EmailField(_("customer email"))
    customer_phone = models.CharField(_("customer phone"), max_length=32)

    # Delivery address snapshot (empty for pickup)
    delivery_street = models.CharField(_("street"), max_length=255, blank=True)
    delivery_street_number = models.CharField(_("street number"), max_length=20, blank=True)
    delivery_floor = models.CharField(_("floor"), max_length=20, blank=True)
    delivery_doorbell_name = models.CharField(_("name on doorbell"), max_length=100, blank=True)
    delivery_city = models.CharField(_("city"), max_length=100, blank=True)
    delivery_postal_code = models.CharField(_("postal code"), max_length=10, blank=True)
    delivery_notes = models.CharField(_("notes for the courier"), max_length=255, blank=True)
    delivery_location = gis_models.PointField(_("delivery location"), srid=4326, null=True)
    customer_notes = models.TextField(_("order notes"), blank=True)

    # Times
    requested_for = models.DateTimeField(
        _("requested for"), null=True, blank=True, help_text=_("Empty = as soon as possible.")
    )
    placed_at = models.DateTimeField(_("placed at"))
    accept_by = models.DateTimeField(
        _("accept by"), help_text=_("The store must answer by then, or the order is cancelled.")
    )
    accepted_at = models.DateTimeField(_("accepted at"), null=True, blank=True)
    estimated_at = models.DateTimeField(
        _("estimated time"), null=True, blank=True, help_text=_("Ready (pickup) or arrival time.")
    )
    completed_at = models.DateTimeField(_("completed at"), null=True, blank=True)
    rejection_reason = models.CharField(_("rejection reason"), max_length=255, blank=True)

    # Money
    currency = models.CharField(_("currency"), max_length=3, default="EUR")
    subtotal = money_field(_("subtotal"))
    discount_total = money_field(_("discounts"), default=Decimal("0.00"))
    delivery_fee = money_field(_("delivery fee"), default=Decimal("0.00"))
    total = money_field(_("total"))
    payment_method = models.CharField(
        _("payment method"), max_length=20, choices=PaymentMethod.choices
    )
    payment_status = models.CharField(
        _("payment status"),
        max_length=10,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )

    class Meta:
        verbose_name = _("order")
        verbose_name_plural = _("orders")
        ordering = ["-placed_at"]
        indexes = [
            # The store portal's main question: "pending/active orders of my store".
            models.Index(fields=["store", "status"], name="orders_store_status"),
            # The 10-minute job: "pending orders past their deadline".
            models.Index(
                fields=["accept_by"],
                condition=Q(status="pending"),
                name="orders_pending_accept_by",
            ),
        ]

    def __str__(self) -> str:
        return f"#{self.number}" if self.number else str(self.public_id)


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="items", verbose_name=_("order")
    )
    product = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="+", verbose_name=_("product")
    )
    product_sku = models.CharField(_("xqpos ID"), max_length=50)
    product_name = models.CharField(_("product"), max_length=150)
    unit_price = money_field(_("unit price"), help_text=_("Including options."))
    quantity = models.PositiveSmallIntegerField(_("quantity"))
    vat_rate = models.PositiveSmallIntegerField(_("VAT rate"))
    line_total = money_field(_("line total"))
    notes = models.CharField(_("notes"), max_length=255, blank=True)

    class Meta:
        verbose_name = _("order item")
        verbose_name_plural = _("order items")
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.quantity} × {self.product_name}"


class OrderItemModifier(models.Model):
    order_item = models.ForeignKey(
        OrderItem, on_delete=models.CASCADE, related_name="modifiers", verbose_name=_("item")
    )
    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="children",
        verbose_name=_("chosen under"),
        help_text=_("For nested choices: Syrup -> Caramel."),
    )
    modifier = models.ForeignKey(
        Modifier, on_delete=models.PROTECT, related_name="+", verbose_name=_("modifier")
    )
    modifier_sku = models.CharField(_("xqpos ID"), max_length=50, blank=True)
    group_name = models.CharField(_("group"), max_length=100)
    modifier_name = models.CharField(_("option"), max_length=100)
    price = money_field(_("price"))

    class Meta:
        verbose_name = _("item option")
        verbose_name_plural = _("item options")
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.group_name}: {self.modifier_name}"


class OrderDiscount(models.Model):
    """One discount on an order (coupon, points, stamp reward). Used from step 9."""

    class Source(models.TextChoices):
        AUTOMATIC = "automatic", _("Automatic discount")
        COUPON = "coupon", _("Coupon")
        POINTS = "points", _("Points")
        STAMP_REWARD = "stamp_reward", _("Stamp card reward")

    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="discounts", verbose_name=_("order")
    )
    source = models.CharField(_("source"), max_length=20, choices=Source.choices)
    code = models.CharField(_("code"), max_length=30, blank=True, help_text=_("Coupon code."))
    description = models.CharField(_("description"), max_length=150)
    amount = money_field(_("amount"))
    applies_to_delivery = models.BooleanField(
        _("on the delivery fee"), default=False, help_text=_("Free delivery, not the items.")
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("free item"),
        help_text=_("The product made free (free-product coupons, stamp card rewards)."),
    )

    class Meta:
        verbose_name = _("discount")
        verbose_name_plural = _("discounts")

    def __str__(self) -> str:
        return f"{self.description}: -{self.amount}"


class OrderEvent(models.Model):
    """The order's history: every status or estimate change, who made it and when."""

    class Type(models.TextChoices):
        PLACED = "placed", _("Placed")
        STATUS_CHANGED = "status_changed", _("Status changed")
        ESTIMATE_CHANGED = "estimate_changed", _("Estimate changed")

    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="events", verbose_name=_("order")
    )
    event_type = models.CharField(_("event"), max_length=20, choices=Type.choices)
    from_status = models.CharField(
        _("from"), max_length=20, choices=OrderStatus.choices, blank=True
    )
    to_status = models.CharField(_("to"), max_length=20, choices=OrderStatus.choices, blank=True)
    estimated_at = models.DateTimeField(_("estimated time"), null=True, blank=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("by"),
        help_text=_("Empty = the customer or the system."),
    )
    note = models.CharField(_("note"), max_length=255, blank=True)
    created_at = models.DateTimeField(_("time"), auto_now_add=True)

    class Meta:
        verbose_name = _("order event")
        verbose_name_plural = _("order history")
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.order} {self.get_event_type_display()}"


class BlockedCustomer(TimeStampedModel):
    """
    A phone number or email whose online orders are refused (someone sending
    fake orders). Set by HQ in admin; the customer is asked to call the store.
    """

    phone = PhoneNumberField(_("phone"), blank=True)
    email = models.EmailField(_("email"), blank=True)
    note = models.CharField(
        _("note"), max_length=255, blank=True, help_text=_("Why, e.g. «3 fake orders, 6/12»")
    )

    class Meta:
        verbose_name = _("blocked customer")
        verbose_name_plural = _("blocked customers")
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(phone="") | ~Q(email=""), name="blocked_customer_phone_or_email"
            )
        ]

    def __str__(self) -> str:
        return " · ".join(str(value) for value in (self.phone, self.email) if value)
