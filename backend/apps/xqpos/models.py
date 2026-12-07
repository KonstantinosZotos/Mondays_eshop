from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel
from apps.orders.models import Order


class PosOrder(TimeStampedModel):
    """
    Sending one order to xqpos: created when the store accepts the order (if
    the store sends to xqpos), then updated by the background task. The
    portal shows its status on the order card.
    """

    class Status(models.TextChoices):
        QUEUED = "queued", _("Waiting to be sent")
        SENDING = "sending", _("Sending")
        SENT = "sent", _("Sent")
        FAILED = "failed", _("Not sent")
        MANUAL = "manual", _("Enter by hand")

    order = models.OneToOneField(
        Order, on_delete=models.CASCADE, related_name="pos", verbose_name=_("order")
    )
    status = models.CharField(
        _("status"), max_length=10, choices=Status.choices, default=Status.QUEUED
    )
    attempts = models.PositiveSmallIntegerField(
        _("attempts"), default=0, help_text=_("Sending attempts that failed or may have failed.")
    )
    error = models.TextField(
        _("problem"), blank=True, help_text=_("Why it wasn't sent, as shown in the portal.")
    )
    xqpos_id = models.CharField(_("xqpos order ID"), max_length=64, blank=True)
    xqpos_number = models.CharField(
        _("POS number"), max_length=20, blank=True, help_text=_("The POS's daily number (nr).")
    )
    sent_at = models.DateTimeField(_("sent at"), null=True, blank=True)

    class Meta:
        verbose_name = _("order sent to xqpos")
        verbose_name_plural = _("orders sent to xqpos")
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.order} → xqpos: {self.get_status_display()}"
