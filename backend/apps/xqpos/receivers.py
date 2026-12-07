"""Orders go to xqpos when the store accepts them (by hand or automatically)."""

from django.dispatch import receiver

from apps.orders.signals import order_status_changed

from .services import pos_order_queue


@receiver(order_status_changed, dispatch_uid="xqpos_send_accepted_order")
def send_accepted_order(sender, order, to_status: str, **kwargs) -> None:
    if to_status == "accepted":
        pos_order_queue(order=order)
