"""
Reacting to order events. The orders module only announces what happened;
this module decides which emails and phone notifications that triggers, so
new reactions can be added without touching orders.
"""

from django.dispatch import receiver

from apps.orders.signals import order_estimate_changed, order_placed, order_status_changed

from .services import EMAIL_FOR_STATUS
from .tasks import send_order_email, send_order_push


@receiver(order_placed)
def email_order_received(sender, order, **kwargs) -> None:
    send_order_email.enqueue(order.id, "order_received")


@receiver(order_status_changed)
def email_status_change(sender, order, to_status, notify=True, **kwargs) -> None:
    if not notify:
        return  # e.g. HQ cancelling a test order
    template = EMAIL_FOR_STATUS.get(to_status)
    if template:
        send_order_email.enqueue(order.id, template)


@receiver(order_status_changed)
def push_status_change(sender, order, to_status, notify=True, **kwargs) -> None:
    # Only for customers with the app; push.py checks the admin settings.
    if order.user_id and notify:
        send_order_push.enqueue(order.id, to_status)


@receiver(order_estimate_changed)
def push_new_time(sender, order, **kwargs) -> None:
    if order.user_id:
        send_order_push.enqueue(order.id, "estimate_changed")
