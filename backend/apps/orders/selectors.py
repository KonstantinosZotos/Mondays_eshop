"""Read-only queries of the orders module."""

from uuid import UUID

from django.db.models import Prefetch
from django.shortcuts import get_object_or_404

from .models import Order, OrderItem


def order_get(*, public_id: UUID) -> Order:
    """
    An order by its tracking ID, with its items and their options loaded in a
    fixed number of queries. 404 if there's no such order.
    """
    items = OrderItem.objects.prefetch_related("modifiers")
    return get_object_or_404(
        Order.objects.select_related("store").prefetch_related(Prefetch("items", queryset=items)),
        public_id=public_id,
    )
