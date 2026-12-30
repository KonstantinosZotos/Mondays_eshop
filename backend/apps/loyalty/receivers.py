"""
Points and stamps follow the order: earned when completed, given back when it
fails. A completed order can only be cancelled by HQ as a test order: then what
it earned is taken back too.
"""

from django.dispatch import receiver

from apps.orders.signals import order_status_changed

from .services import points_earn_for_order, points_reverse_for_order, points_take_back_for_order
from .stamp_services import (
    stamps_earn_for_order,
    stamps_reverse_for_order,
    stamps_take_back_for_order,
)

FAILED = ("rejected", "not_responded", "cancelled")


@receiver(order_status_changed, dispatch_uid="loyalty_follow_order")
def follow_order(sender, order, to_status: str, from_status: str = "", **kwargs) -> None:
    if to_status == "completed":
        points_earn_for_order(order=order)
        stamps_earn_for_order(order=order)
    elif to_status in FAILED:
        points_reverse_for_order(order=order)
        stamps_reverse_for_order(order=order)
        if from_status == "completed":
            points_take_back_for_order(order=order)
            stamps_take_back_for_order(order=order)
