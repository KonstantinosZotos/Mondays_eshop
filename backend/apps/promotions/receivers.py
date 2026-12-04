"""Gives a coupon use back when its order fails (rejected, no answer, cancelled)."""

from django.dispatch import receiver

from apps.orders.signals import order_status_changed

from .services import FAILED_ORDER_STATUSES, redemptions_void_for_order


@receiver(order_status_changed, dispatch_uid="promotions_void_coupon_use")
def void_coupon_use_when_order_fails(sender, order, to_status: str, **kwargs) -> None:
    if to_status in FAILED_ORDER_STATUSES:
        redemptions_void_for_order(order=order)
