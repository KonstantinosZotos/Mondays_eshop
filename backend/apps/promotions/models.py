"""
Coupons, created by HQ in Django admin, and their uses (redemptions).

A use is saved with the order, in the same transaction. If the order then
fails (rejected, no answer, cancelled), the use becomes void and no longer
counts towards the coupon's limits: the customer can use the coupon again.
"""

import secrets
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.catalog.models import Category, Product
from apps.core.models import TimeStampedModel
from apps.stores.models import Store


class DiscountType(models.TextChoices):
    PERCENTAGE = "percentage", _("Percentage off")
    FIXED_AMOUNT = "fixed_amount", _("Fixed amount off")
    FREE_DELIVERY = "free_delivery", _("Free delivery")
    FREE_PRODUCT = "free_product", _("Free product")


class CouponFulfilment(models.TextChoices):
    ANY = "any", _("Delivery and pickup")
    DELIVERY = "delivery", _("Delivery only")
    PICKUP = "pickup", _("Pickup only")


code_validator = RegexValidator(
    r"^[A-Za-z0-9-]+$", _("Use only letters, numbers and dashes (e.g. SUMMER-10).")
)


class Coupon(TimeStampedModel):
    code = models.CharField(
        _("code"),
        max_length=30,
        unique=True,
        blank=True,  # automatic coupons get one made up (see save)
        validators=[code_validator],
        help_text=_(
            "What customers type. Saved in capitals; typing is case-insensitive. "
            "Automatic coupons need none."
        ),
    )
    is_automatic = models.BooleanField(
        _("automatic (no code)"),
        default=False,
        help_text=_(
            "Applied by itself to every order that meets its conditions, without a code "
            "(e.g. a permanent e-shop discount). A customer's coupon code applies on top. "
            "If several automatic coupons fit, the customer gets the biggest."
        ),
    )
    title = models.CharField(
        _("title"),
        max_length=100,
        help_text=_("Shown to customers, e.g. “Free delivery all weekend”."),
    )
    internal_note = models.CharField(_("internal note"), max_length=255, blank=True)
    discount_type = models.CharField(_("discount"), max_length=20, choices=DiscountType.choices)
    value = models.DecimalField(
        _("value"),
        max_digits=8,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0"))],
        help_text=_("Percent for “percentage off”, euros for “fixed amount off”."),
    )
    max_discount = models.DecimalField(
        _("maximum discount"),
        max_digits=8,
        decimal_places=2,
        null=True,
        blank=True,
        help_text=_("Optional cap in euros, for percentage and free-product coupons."),
    )
    min_order_total = models.DecimalField(
        _("minimum order"),
        max_digits=8,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text=_("Cart total (before discounts) needed to use the coupon."),
    )
    fulfilment = models.CharField(
        _("valid for"), max_length=10, choices=CouponFulfilment.choices, default="any"
    )
    stores = models.ManyToManyField(
        Store,
        blank=True,
        related_name="+",
        verbose_name=_("stores"),
        help_text=_("Empty = every store."),
    )
    products = models.ManyToManyField(
        Product,
        blank=True,
        related_name="+",
        verbose_name=_("products"),
        help_text=_("The discount applies to these products and categories. Empty = whole cart."),
    )
    categories = models.ManyToManyField(
        Category, blank=True, related_name="+", verbose_name=_("categories")
    )
    valid_from = models.DateTimeField(_("valid from"), null=True, blank=True)
    valid_until = models.DateTimeField(_("valid until"), null=True, blank=True)
    usage_limit_total = models.PositiveIntegerField(
        _("total uses"), null=True, blank=True, help_text=_("Empty = unlimited.")
    )
    usage_limit_per_customer = models.PositiveIntegerField(
        _("uses per customer"),
        null=True,
        blank=True,
        default=1,
        help_text=_("Empty = unlimited."),
    )
    first_order_only = models.BooleanField(_("first order only"), default=False)
    allow_guests = models.BooleanField(
        _("guests can use it"),
        default=False,
        help_text=_("Off: customers must log in (stops one person using it with many emails)."),
    )
    combinable_with_loyalty = models.BooleanField(
        _("combine with points and stamps"), default=False
    )
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("coupon")
        verbose_name_plural = _("coupons")
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.code

    def save(self, *args, **kwargs) -> None:
        self.code = self.code.strip().upper()
        if not self.code and self.is_automatic:
            # Only to keep codes unique: automatic coupons are never looked up by code.
            self.code = f"AUTO-{secrets.token_hex(4).upper()}"
        super().save(*args, **kwargs)

    def clean(self) -> None:
        errors = {}
        if self.discount_type == DiscountType.PERCENTAGE and not 0 < self.value <= 100:
            errors["value"] = _("A percentage must be between 1 and 100.")
        if self.discount_type == DiscountType.FIXED_AMOUNT and self.value <= 0:
            errors["value"] = _("Enter the amount in euros.")
        if self.discount_type == DiscountType.FREE_DELIVERY and self.fulfilment == "pickup":
            errors["fulfilment"] = _("Free delivery can't be for pickup only.")
        if self.valid_from and self.valid_until and self.valid_until <= self.valid_from:
            errors["valid_until"] = _("Must be after “valid from”.")
        if not self.is_automatic and not self.code.strip():
            errors["code"] = _("Enter the code customers type, or make the coupon automatic.")
        if self.is_automatic and self.discount_type == DiscountType.FREE_PRODUCT:
            errors["discount_type"] = _(
                "An automatic coupon can take off a percentage or an amount, or make delivery free."
            )
        if errors:
            raise ValidationError(errors)


class CouponRedemption(TimeStampedModel):
    """One use of a coupon, on one order."""

    coupon = models.ForeignKey(
        Coupon, on_delete=models.PROTECT, related_name="redemptions", verbose_name=_("coupon")
    )
    order = models.OneToOneField(  # one coupon per order
        "orders.Order",
        on_delete=models.CASCADE,
        related_name="coupon_redemption",
        verbose_name=_("order"),
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("customer"),
    )
    customer_email = models.EmailField(_("email"))  # per-customer limits, guests too
    discount_amount = models.DecimalField(_("discount"), max_digits=8, decimal_places=2)
    is_void = models.BooleanField(
        _("void"), default=False, help_text=_("The order failed: this use doesn't count.")
    )

    class Meta:
        verbose_name = _("coupon use")
        verbose_name_plural = _("coupon uses")
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["coupon", "is_void"], name="promotions_redemption_counts")]

    def __str__(self) -> str:
        return f"{self.coupon} · {self.order}"
