"""
Reacting to order events. The orders module only announces what happened;
this module decides which emails that triggers, so new reactions (SMS, push
notifications) can be added without touching orders.
"""

from django.dispatch import receiver

from apps.orders.signals import order_placed, order_status_changed

from .services import EMAIL_FOR_STATUS
from .tasks import send_order_email


@receiver(order_placed)
def email_order_received(sender, order, **kwargs) -> None:
    send_order_email.enqueue(order.id, "order_received")


@receiver(order_status_changed)
def email_status_change(sender, order, to_status, **kwargs) -> None:
    template = EMAIL_FOR_STATUS.get(to_status)
    if template:
        send_order_email.enqueue(order.id, template)
