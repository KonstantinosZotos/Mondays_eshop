from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.contrib.gis.db import models as gis_models
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _
from phonenumber_field.modelfields import PhoneNumberField

from apps.core.models import TimeStampedModel

from .managers import UserManager


class User(AbstractUser):
    """
    A person who can log in: a customer, store staff or an HQ admin.

    Customers log in with their email, so the username field is removed and
    email becomes the unique login field.

    Roles: every user can order as a customer; HQ admins have is_staff=True;
    store staff are linked to stores in the stores module.
    """

    username = None
    email = models.EmailField(_("email address"), unique=True)
    # Optional in the database (admins created from the command line have none),
    # but required by the customer signup form.
    phone = PhoneNumberField(_("phone"), blank=True)
    preferred_language = models.CharField(
        _("preferred language"),
        max_length=8,
        choices=settings.LANGUAGES,
        default="el",
        help_text=_("Language used for emails."),
    )
    marketing_opt_in = models.BooleanField(
        _("newsletter consent"),
        default=False,
        help_text=_("The user agreed to receive marketing emails."),
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []  # asked by createsuperuser besides email/password

    objects = UserManager()

    class Meta:
        verbose_name = _("user")
        verbose_name_plural = _("users")

    def __str__(self) -> str:
        return self.email


class Address(TimeStampedModel):
    """A delivery address saved by a customer for faster checkout."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # deleting a user deletes their addresses
        related_name="addresses",
        verbose_name=_("user"),
    )
    label = models.CharField(_("label"), max_length=50, blank=True, help_text=_("e.g. Home"))
    street = models.CharField(_("street"), max_length=255)
    street_number = models.CharField(_("street number"), max_length=20)
    floor = models.CharField(_("floor"), max_length=20, blank=True)
    doorbell_name = models.CharField(_("name on doorbell"), max_length=100, blank=True)
    city = models.CharField(_("city"), max_length=100)
    postal_code = models.CharField(_("postal code"), max_length=10)
    notes = models.CharField(_("notes for the courier"), max_length=255, blank=True)
    # GPS coordinates from the address autocomplete. Used to find which store's
    # delivery zone contains the address. Point(x=longitude, y=latitude).
    location = gis_models.PointField(_("location"), srid=4326, null=True, blank=True)
    is_default = models.BooleanField(_("default address"), default=False)

    class Meta:
        verbose_name = _("address")
        verbose_name_plural = _("addresses")
        ordering = ["-is_default", "-created_at"]
        constraints = [
            # The database itself guarantees at most one default address per
            # user, even if application code has a bug. ("Partial" unique
            # constraint: only rows where is_default is true are checked.)
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(is_default=True),
                name="accounts_one_default_address_per_user",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.street} {self.street_number}, {self.city}"
