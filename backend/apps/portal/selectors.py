from datetime import datetime, time

from django.db.models import Prefetch, Q, QuerySet
from django.utils import timezone

from apps.orders.models import Order, OrderItem
from apps.orders.workflow import ACTIVE
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import Store


def board_orders(*, store: Store, now: datetime | None = None) -> QuerySet[Order]:
    """
    The orders board: every active order, plus today's finished ones (so staff
    can look back), newest first. Items, options and discounts load in 3
    extra queries.
    """
    now = now or timezone.now()
    start_of_day = datetime.combine(now.astimezone(STORE_TIMEZONE).date(), time(0), STORE_TIMEZONE)
    items = OrderItem.objects.prefetch_related("modifiers")
    return (
        Order.objects.filter(store=store)
        .filter(Q(status__in=ACTIVE) | Q(placed_at__gte=start_of_day))
        .prefetch_related(Prefetch("items", queryset=items), "discounts")
        .order_by("-placed_at")
    )
