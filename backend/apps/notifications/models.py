from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel
from apps.orders.models import Order


class EmailLog(TimeStampedModel):
    """
    Every email sent to a customer. When someone says "I never got the email",
    support can check what was sent, when, and whether it failed.
    """

    class Status(models.TextChoices):
        QUEUED = "queued", _("Queued")
        SENT = "sent", _("Sent")
        FAILED = "failed", _("Failed")

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="emails",
        verbose_name=_("order"),
    )
    recipient = models.EmailField(_("recipient"))
    template = models.CharField(_("email"), max_length=50, help_text=_("e.g. order_accepted"))
    language = models.CharField(_("language"), max_length=5)
    subject = models.CharField(_("subject"), max_length=200, blank=True)
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.QUEUED
    )
    error = models.TextField(_("error"), blank=True)
    sent_at = models.DateTimeField(_("sent at"), null=True, blank=True)

    class Meta:
        verbose_name = _("email")
        verbose_name_plural = _("email log")
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.template} → {self.recipient}"


class PushDevice(TimeStampedModel):
    """
    A phone with the app, logged in as this customer: where order
    notifications go. The token comes from Expo's push service; it's removed
    at logout, and when Expo says the app was uninstalled.
    """

    class Platform(models.TextChoices):
        IOS = "ios", "iOS"
        ANDROID = "android", "Android"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_devices",
        verbose_name=_("customer"),
    )
    token = models.CharField(_("push token"), max_length=200, unique=True)
    platform = models.CharField(_("platform"), max_length=10, choices=Platform.choices)

    class Meta:
        verbose_name = _("phone with the app")
        verbose_name_plural = _("phones with the app")
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.user} · {self.get_platform_display()}"


class PushSettings(models.Model):
    """
    Which order updates send a notification to the customer's phone (one row,
    edited in admin). Emails don't depend on these.
    """

    accepted = models.BooleanField(_("accepted (with the time)"), default=True)
    ready = models.BooleanField(_("ready for pickup"), default=True)
    out_for_delivery = models.BooleanField(_("on its way"), default=True)
    rejected = models.BooleanField(_("rejected"), default=True)
    not_responded = models.BooleanField(_("no answer from the store"), default=True)
    cancelled = models.BooleanField(_("cancelled"), default=True)
    estimate_changed = models.BooleanField(_("new time"), default=False)
    completed = models.BooleanField(_("completed"), default=False)

    class Meta:
        verbose_name = _("order notification settings")
        verbose_name_plural = _("order notification settings")

    def __str__(self) -> str:
        return str(_("Order notifications"))

    def save(self, *args, **kwargs) -> None:
        self.pk = 1  # always the same row
        super().save(*args, **kwargs)

    @classmethod
    def load(cls) -> "PushSettings":
        """The one row (made with the defaults the first time)."""
        settings_row, _created = cls.objects.get_or_create(pk=1)
        return settings_row

    def sends(self, event: str) -> bool:
        return bool(getattr(self, event, False))
