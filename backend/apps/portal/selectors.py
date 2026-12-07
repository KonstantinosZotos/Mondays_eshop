from datetime import datetime, time

from django.db.models import Exists, OuterRef, Prefetch, Q, QuerySet
from django.utils import timezone

from apps.orders.models import Order, OrderEvent, OrderItem
from apps.orders.workflow import ACTIVE
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import Store


def board_orders(*, store: Store, now: datetime | None = None) -> QuerySet[Order]:
    """
    The orders board: every active order, plus today's finished ones (so staff
    can look back), newest first, with the xqpos sending of each. Items,
    options and discounts load in 3 extra queries.
    """
    now = now or timezone.now()
    start_of_day = datetime.combine(now.astimezone(STORE_TIMEZONE).date(), time(0), STORE_TIMEZONE)
    items = OrderItem.objects.prefetch_related("modifiers")
    # Accepted by the system, not by staff: the portal rings and prints these on arrival.
    accepted_by_system = OrderEvent.objects.filter(
        order=OuterRef("pk"), to_status="accepted", actor__isnull=True
    )
    return (
        Order.objects.filter(store=store)
        .filter(Q(status__in=ACTIVE) | Q(placed_at__gte=start_of_day))
        .annotate(auto_accepted=Exists(accepted_by_system))
        .select_related("pos")
        .prefetch_related(Prefetch("items", queryset=items), "discounts")
        .order_by("-placed_at")
    )
