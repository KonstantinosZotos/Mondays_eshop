from datetime import datetime
from decimal import Decimal

from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from phonenumber_field.modelfields import PhoneNumberField

from apps.core.models import TimeStampedModel


class Weekday(models.IntegerChoices):
    MONDAY = 0, _("Monday")
    TUESDAY = 1, _("Tuesday")
    WEDNESDAY = 2, _("Wednesday")
    THURSDAY = 3, _("Thursday")
    FRIDAY = 4, _("Friday")
    SATURDAY = 5, _("Saturday")
    SUNDAY = 6, _("Sunday")


class Store(TimeStampedModel):
    """
    A Mondays store. The name is translated (name_el / name_en columns,
    registered in translation.py).
    """

    name = models.CharField(_("name"), max_length=100)
    slug = models.SlugField(_("slug"), unique=True, help_text=_("Used in web addresses."))
    phone = PhoneNumberField(_("phone"), blank=True)
    email = models.EmailField(_("email"), blank=True)
    address = models.CharField(_("address"), max_length=255)
    # Point(x=longitude, y=latitude) in GPS coordinates (WGS84, SRID 4326).
    location = gis_models.PointField(_("location"), srid=4326)

    offers_pickup = models.BooleanField(
        _("offers pickup"),
        default=True,
        help_text=_(
            "Untick to stop pickup orders until it is ticked again. Store staff can also "
            "switch this from the portal."
        ),
    )
    offers_delivery = models.BooleanField(
        _("offers delivery"),
        default=True,
        help_text=_(
            "Untick to stop delivery orders until it is ticked again. Store staff can also "
            "switch this from the portal."
        ),
    )
    delivery_fee = models.DecimalField(
        _("delivery fee"),
        max_digits=6,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0"))],
    )
    min_order_for_delivery = models.DecimalField(
        _("minimum order for delivery"),
        max_digits=6,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0"))],
    )
    default_pickup_minutes = models.PositiveSmallIntegerField(
        _("default pickup time (minutes)"),
        default=15,
        help_text=_("Suggested estimate when staff accept a pickup order."),
    )
    default_delivery_minutes = models.PositiveSmallIntegerField(
        _("default delivery time (minutes)"),
        default=35,
        help_text=_("Suggested estimate when staff accept a delivery order."),
    )
    auto_accept = models.BooleanField(
        _("accept orders automatically"),
        default=False,
        help_text=_(
            "New orders are accepted at once with the default pickup or delivery time. Store "
            "staff can also switch this from the portal."
        ),
    )
    sends_to_xqpos = models.BooleanField(
        _("send orders to xqpos"),
        default=False,
        help_text=_(
            "Accepted orders go to the store's xqpos POS. The store's xqpos keys must be in the "
            "server's .env: XQPOS_<NAME>_X4ID and XQPOS_<NAME>_APIKEY, where <NAME> is the slug "
            "without “mondays-”, in capitals with _ (mondays-agia-paraskevi → AGIA_PARASKEVI)."
        ),
    )
    paused_until = models.DateTimeField(
        _("online orders paused until"),
        null=True,
        blank=True,
        help_text=_(
            "Staff pause online orders when overloaded (for some minutes, or until closing). "
            "Empty = taking orders."
        ),
    )
    is_active = models.BooleanField(
        _("active"), default=True, help_text=_("Inactive stores are hidden everywhere.")
    )

    class Meta:
        verbose_name = _("store")
        verbose_name_plural = _("stores")
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name

    def is_paused(self, at: datetime | None = None) -> bool:
        return self.paused_until is not None and self.paused_until > (at or timezone.now())


class OpeningHours(TimeStampedModel):
    """
    One opening period on a weekday. Several rows per day allow split shifts
    (07:00-15:00 and 17:00-23:00). If closes_at is earlier than opens_at, the
    period ends after midnight (e.g. 18:00-02:00).
    """

    store = models.ForeignKey(
        Store, on_delete=models.CASCADE, related_name="opening_hours", verbose_name=_("store")
    )
    weekday = models.PositiveSmallIntegerField(_("weekday"), choices=Weekday.choices)
    opens_at = models.TimeField(_("opens at"))
    closes_at = models.TimeField(_("closes at"))

    class Meta:
        verbose_name = _("opening hours")
        verbose_name_plural = _("opening hours")
        ordering = ["weekday", "opens_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(opens_at=F("closes_at")),
                name="stores_opening_hours_not_empty",
                violation_error_message=_("Opening and closing time can't be the same."),
            ),
        ]

    def __str__(self) -> str:
        return f"{self.get_weekday_display()} {self.opens_at:%H:%M}-{self.closes_at:%H:%M}"


class SpecialHours(TimeStampedModel):
    """
    Different hours on a specific date (e.g. a holiday). When a date has any
    special-hours rows, they replace the weekly opening hours for that date.
    """

    store = models.ForeignKey(
        Store, on_delete=models.CASCADE, related_name="special_hours", verbose_name=_("store")
    )
    date = models.DateField(_("date"))
    is_closed = models.BooleanField(_("closed all day"), default=False)
    opens_at = models.TimeField(_("opens at"), null=True, blank=True)
    closes_at = models.TimeField(_("closes at"), null=True, blank=True)

    class Meta:
        verbose_name = _("special hours")
        verbose_name_plural = _("special hours")
        ordering = ["date", "opens_at"]
        constraints = [
            # Either "closed all day" with no times, or open with both times.
            models.CheckConstraint(
                condition=(
                    Q(is_closed=True, opens_at__isnull=True, closes_at__isnull=True)
                    | Q(is_closed=False, opens_at__isnull=False, closes_at__isnull=False)
                ),
                name="stores_special_hours_closed_or_times",
                violation_error_message=_(
                    "Either tick 'closed all day', or fill in both opening and closing time."
                ),
            ),
        ]

    def __str__(self) -> str:
        if self.is_closed:
            return f"{self.date}: {_('closed')}"
        return f"{self.date}: {self.opens_at:%H:%M}-{self.closes_at:%H:%M}"


class DeliveryZone(TimeStampedModel):
    """An area a store delivers to, drawn on a map or imported from a file."""

    store = models.ForeignKey(
        Store, on_delete=models.CASCADE, related_name="delivery_zones", verbose_name=_("store")
    )
    name = models.CharField(_("name"), max_length=100)
    area = gis_models.MultiPolygonField(_("area"), srid=4326)
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("delivery zone")
        verbose_name_plural = _("delivery zones")
        ordering = ["store__name", "name"]

    def __str__(self) -> str:
        return f"{self.store}: {self.name}"


class StoreMembership(TimeStampedModel):
    """Links a staff user to a store they work in (gives access to its portal)."""

    class Role(models.TextChoices):
        STAFF = "staff", _("Staff")
        MANAGER = "manager", _("Manager")

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="store_memberships",
        verbose_name=_("user"),
    )
    store = models.ForeignKey(
        Store, on_delete=models.CASCADE, related_name="memberships", verbose_name=_("store")
    )
    role = models.CharField(_("role"), max_length=10, choices=Role.choices, default=Role.STAFF)

    class Meta:
        verbose_name = _("store staff member")
        verbose_name_plural = _("store staff")
        constraints = [
            models.UniqueConstraint(fields=["user", "store"], name="stores_unique_membership"),
        ]

    def __str__(self) -> str:
        return f"{self.user} @ {self.store} ({self.get_role_display()})"
