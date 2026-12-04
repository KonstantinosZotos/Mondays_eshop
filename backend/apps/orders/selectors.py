"""Read-only queries of the orders module."""

from uuid import UUID

from django.db.models import Prefetch
from django.shortcuts import get_object_or_404

from .models import Order, OrderItem


def _with_details():
    """Orders with their store, items and options, in a fixed number of queries."""
    items = OrderItem.objects.prefetch_related("modifiers")
    return Order.objects.select_related("store").prefetch_related(
        Prefetch("items", queryset=items), "events"
    )


def order_get(*, public_id: UUID) -> Order:
    """An order by its tracking ID (404 if there's no such order)."""
    return get_object_or_404(_with_details(), public_id=public_id)


def order_get_by_id(*, order_id: int) -> Order:
    """An order by its database id (for background tasks)."""
    return _with_details().get(pk=order_id)
