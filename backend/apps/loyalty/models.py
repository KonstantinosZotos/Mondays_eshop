"""
Loyalty points.

- PointsProgram: the scheme, set by HQ in admin (one active at a time).
- LoyaltyAccount: a customer's balance and member code (for the QR code).
- PointsTransaction: the ledger. Every change is a row (+ earned, - used);
  the balance is their sum. The account's `points_balance` is a cached copy,
  updated in the same database transaction as each row, so it can't drift.
"""

import secrets
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from apps.catalog.models import Category, Product
from apps.core.models import TimeStampedModel


class PointsProgram(TimeStampedModel):
    name = models.CharField(_("name"), max_length=100, default="Monday's Points")
    is_active = models.BooleanField(
        _("active"),
        default=False,
        help_text=_("Customers see and earn points only while a program is active."),
    )

    # Earning
    points_per_euro = models.DecimalField(
        _("points per euro"),
        max_digits=6,
        decimal_places=2,
        default=Decimal("1.00"),
        validators=[MinValueValidator(Decimal("0"))],
        help_text=_(
            "Points for each euro spent on items (after discounts, without the "
            "delivery fee). 0 = none."
        ),
    )
    points_per_order = models.PositiveIntegerField(
        _("points per order"),
        default=0,
        help_text=_("Fixed points for every completed order, whatever the total. 0 = none."),
    )
    welcome_bonus_points = models.PositiveIntegerField(
        _("welcome bonus"),
        default=50,
        help_text=_("Extra points with a customer's first completed order. 0 = none."),
    )

    # Using points
    reward_points = models.PositiveIntegerField(
        _("points"),
        default=100,
        validators=[MinValueValidator(1)],
        help_text=_("Together with the next field: “70 points = €2.00”."),
    )
    reward_value = models.DecimalField(
        _("are worth (€)"),
        max_digits=6,
        decimal_places=2,
        default=Decimal("5.00"),
        validators=[MinValueValidator(Decimal("0"))],
        help_text=_("0 = points can't be used (customers only collect them)."),
    )
    redeem_in_steps = models.BooleanField(
        _("only in full steps"),
        default=True,
        help_text=_(
            "On: points are used 70, 140, 210… at a time and the rest stays. Off: any "
            "number of points, each worth its share."
        ),
    )
    min_points_to_redeem = models.PositiveIntegerField(
        _("minimum points to use"),
        default=100,
        help_text=_("In full steps, at least one step is always needed."),
    )
    max_redeem_percent = models.PositiveSmallIntegerField(
        _("maximum percent of an order"),
        default=50,
        validators=[MaxValueValidator(100)],
        help_text=_(
            "Points can pay at most this percentage of the items. 0 = points can't "
            "be used (customers only collect them)."
        ),
    )

    # Expiry
    expire_after_inactive_months = models.PositiveSmallIntegerField(
        _("expire after months without orders"),
        null=True,
        blank=True,
        default=12,
        help_text=_(
            "The whole balance expires if the customer completes no order for this "
            "long. Empty = points never expire."
        ),
    )

    class Meta:
        verbose_name = _("points program")
        verbose_name_plural = _("points programs")
        constraints = [
            models.UniqueConstraint(
                fields=["is_active"], condition=Q(is_active=True), name="loyalty_one_active_program"
            )
        ]

    def __str__(self) -> str:
        return self.name

    @property
    def can_redeem(self) -> bool:
        """False while points can only be collected (value or maximum set to 0)."""
        return self.reward_value > 0 and self.max_redeem_percent > 0

    @property
    def effective_min_points(self) -> int:
        """In steps, at least one full step (70 points) is needed."""
        if self.redeem_in_steps:
            return max(self.min_points_to_redeem, self.reward_points)
        return max(self.min_points_to_redeem, 1)


class PointsRule(TimeStampedModel):
    """Extra points per item bought: "10 points for every coffee"."""

    program = models.ForeignKey(
        PointsProgram,
        on_delete=models.CASCADE,
        related_name="item_rules",
        verbose_name=_("program"),
    )
    name = models.CharField(
        _("name"), max_length=100, help_text=_("Shown to customers, e.g. “Every coffee”.")
    )
    points_per_item = models.PositiveIntegerField(_("points per item"))
    products = models.ManyToManyField(
        Product, blank=True, related_name="+", verbose_name=_("products")
    )
    categories = models.ManyToManyField(
        Category, blank=True, related_name="+", verbose_name=_("categories")
    )

    class Meta:
        verbose_name = _("points per item")
        verbose_name_plural = _("points per item")
        ordering = ["-points_per_item", "id"]

    def __str__(self) -> str:
        return f"{self.name}: {self.points_per_item}"


def new_member_code() -> str:
    """12 random characters without look-alikes (no 0/O, 1/I): "K7QM-3XPA-9TRD"."""
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    raw = "".join(secrets.choice(alphabet) for _ in range(12))
    return f"{raw[:4]}-{raw[4:8]}-{raw[8:]}"


class LoyaltyAccount(TimeStampedModel):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="loyalty_account",
        verbose_name=_("customer"),
    )
    member_code = models.CharField(
        _("member code"),
        max_length=14,
        unique=True,
        default=new_member_code,
        help_text=_("Shown as a QR code; random, so it reveals nothing about the customer."),
    )
    points_balance = models.IntegerField(_("points"), default=0)
    last_activity_at = models.DateTimeField(
        _("last completed order"), null=True, blank=True, help_text=_("Used for expiry.")
    )

    class Meta:
        verbose_name = _("loyalty account")
        verbose_name_plural = _("loyalty accounts")

    def __str__(self) -> str:
        return f"{self.user} · {self.points_balance}"


class PointsTransaction(models.Model):
    class Kind(models.TextChoices):
        EARN = "earn", _("Earned")
        WELCOME = "welcome", _("Welcome bonus")
        REDEEM = "redeem", _("Used")
        REVERSE = "reverse", _("Given back")
        EXPIRE = "expire", _("Expired")
        ADJUST = "adjust", _("Correction")

    account = models.ForeignKey(
        LoyaltyAccount,
        on_delete=models.CASCADE,
        related_name="transactions",
        verbose_name=_("account"),
    )
    kind = models.CharField(_("type"), max_length=10, choices=Kind.choices)
    points = models.IntegerField(_("points"), help_text=_("+ added, - taken."))
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="points_transactions",
        verbose_name=_("order"),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("by"),
        help_text=_("For corrections made in admin."),
    )
    note = models.CharField(_("note"), max_length=255, blank=True)
    created_at = models.DateTimeField(_("time"), auto_now_add=True)

    class Meta:
        verbose_name = _("points transaction")
        verbose_name_plural = _("points history")
        ordering = ["-created_at", "-id"]
        constraints = [
            # Each order earns, uses and gives back at most once, even if a
            # signal or task runs twice.
            models.UniqueConstraint(
                fields=["order", "kind"],
                condition=Q(kind__in=["earn", "welcome", "redeem", "reverse"]),
                name="loyalty_once_per_order",
            )
        ]

    def __str__(self) -> str:
        return f"{self.get_kind_display()} {self.points:+d}"


# --- Stamp cards ------------------------------------------------------------------------


class StampCardProgram(TimeStampedModel):
    """A stamp card: "9 coffees, the 10th free". Several can run at the same time."""

    name = models.CharField(
        _("name"), max_length=100, help_text=_("Shown to customers, e.g. “Coffee card”.")
    )
    is_active = models.BooleanField(_("active"), default=False)
    stamps_required = models.PositiveSmallIntegerField(
        _("stamps for the reward"),
        default=9,
        validators=[MinValueValidator(1)],
        help_text=_("9 = nine coffees, the tenth free."),
    )
    stamps_per_item = models.PositiveSmallIntegerField(
        _("stamps per item"), default=1, validators=[MinValueValidator(1)]
    )
    earn_products = models.ManyToManyField(
        Product,
        blank=True,
        related_name="+",
        verbose_name=_("products that earn stamps"),
    )
    earn_categories = models.ManyToManyField(
        Category,
        blank=True,
        related_name="+",
        verbose_name=_("categories that earn stamps"),
    )
    reward_products = models.ManyToManyField(
        Product,
        blank=True,
        related_name="+",
        verbose_name=_("products that can be the reward"),
    )
    reward_categories = models.ManyToManyField(
        Category,
        blank=True,
        related_name="+",
        verbose_name=_("categories that can be the reward"),
        help_text=_("The cheapest of these in the cart becomes free, with its options."),
    )
    reward_max_value = models.DecimalField(
        _("maximum reward"),
        max_digits=6,
        decimal_places=2,
        null=True,
        blank=True,
        help_text=_("Optional cap in euros, e.g. a free coffee up to €4.50."),
    )
    valid_from = models.DateTimeField(_("valid from"), null=True, blank=True)
    valid_until = models.DateTimeField(_("valid until"), null=True, blank=True)
    expire_after_inactive_months = models.PositiveSmallIntegerField(
        _("expire after months without stamps"),
        null=True,
        blank=True,
        default=12,
        help_text=_("A card's stamps expire if it gets no stamp for this long. Empty = never."),
    )

    class Meta:
        verbose_name = _("stamp card")
        verbose_name_plural = _("stamp cards")
        ordering = ["id"]

    def __str__(self) -> str:
        return self.name


class StampCard(TimeStampedModel):
    """One customer's card of one program."""

    program = models.ForeignKey(
        StampCardProgram, on_delete=models.CASCADE, related_name="cards", verbose_name=_("card")
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="stamp_cards",
        verbose_name=_("customer"),
    )
    stamps_balance = models.IntegerField(_("stamps"), default=0)
    last_activity_at = models.DateTimeField(
        _("last stamp"), null=True, blank=True, help_text=_("Used for expiry.")
    )

    class Meta:
        verbose_name = _("customer's stamp card")
        verbose_name_plural = _("customers' stamp cards")
        constraints = [
            models.UniqueConstraint(fields=["program", "user"], name="loyalty_one_card_per_program")
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.program} · {self.stamps_balance}"


class StampTransaction(models.Model):
    class Kind(models.TextChoices):
        EARN = "earn", _("Earned")
        REDEEM = "redeem", _("Reward")
        REVERSE = "reverse", _("Given back")
        EXPIRE = "expire", _("Expired")
        ADJUST = "adjust", _("Correction")

    card = models.ForeignKey(
        StampCard, on_delete=models.CASCADE, related_name="transactions", verbose_name=_("card")
    )
    kind = models.CharField(_("type"), max_length=10, choices=Kind.choices)
    stamps = models.IntegerField(_("stamps"), help_text=_("+ added, - taken."))
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="stamp_transactions",
        verbose_name=_("order"),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("by"),
    )
    note = models.CharField(_("note"), max_length=255, blank=True)
    created_at = models.DateTimeField(_("time"), auto_now_add=True)

    class Meta:
        verbose_name = _("stamp transaction")
        verbose_name_plural = _("stamp history")
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["card", "order", "kind"],
                condition=Q(kind__in=["earn", "redeem", "reverse"]),
                name="loyalty_stamps_once_per_order",
            )
        ]

    def __str__(self) -> str:
        return f"{self.get_kind_display()} {self.stamps:+d}"
