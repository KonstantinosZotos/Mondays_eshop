"""Read-only queries of the orders module."""

from collections.abc import Sequence
from datetime import datetime, timedelta
from uuid import UUID

from django.db.models import Prefetch, Q, QuerySet
from django.shortcuts import get_object_or_404
from django.utils import timezone

from apps.accounts.models import User

from .models import Order, OrderItem


def _with_details():
    """Orders with their store, items and options, in a fixed number of queries."""
    items = OrderItem.objects.prefetch_related("modifiers")
    return Order.objects.select_related("store").prefetch_related(
        Prefetch("items", queryset=items),
        "events",
        "discounts",
        "points_transactions",
        "stamp_transactions",
    )


def order_get(*, public_id: UUID) -> Order:
    """An order by its tracking ID (404 if there's no such order)."""
    return get_object_or_404(_with_details(), public_id=public_id)


def order_get_by_id(*, order_id: int) -> Order:
    """An order by its database id (for background tasks)."""
    return _with_details().get(pk=order_id)


def _summaries() -> QuerySet[Order]:
    """Orders for lists: store and item names, no options or history."""
    return Order.objects.select_related("store").prefetch_related("items")


def orders_of_customer(*, user: User) -> QuerySet[Order]:
    """A customer's orders, newest first (only those placed while logged in)."""
    return _summaries().filter(user=user).order_by("-placed_at")


RECENT = timedelta(hours=24)


def orders_recent(
    *, public_ids: Sequence[UUID], user: User, now: datetime | None = None
) -> QuerySet[Order]:
    """
    Orders of the last 24 hours that the app may show in its "your order"
    bubble: those whose tracking IDs this device remembers (guests too), and a
    logged-in customer's own orders from any device. Newest first.
    """
    since = (now or timezone.now()) - RECENT
    mine = Q(public_id__in=public_ids)
    if user.is_authenticated:
        mine |= Q(user=user)
    return _summaries().filter(mine, placed_at__gte=since).order_by("-placed_at")
