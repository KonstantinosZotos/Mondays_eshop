"""
What happens to an order after it is placed: the store accepts or rejects it,
marks it ready / out for delivery / completed, the customer may cancel while
it is pending, orders nobody answers are cancelled after 10 minutes, and
orders staff forget to finish are completed an hour after their promised time.

Every change goes through _change_status(), which:
- locks the order row while changing it (select_for_update), so two changes
  at the same moment (staff accepting just as the 10 minutes run out) can't
  both win,
- refuses changes the status flow doesn't allow,
- records an OrderEvent (who, when, what),
- announces the change after the transaction is committed (order_status_changed).
"""

from collections.abc import Callable
from datetime import datetime, timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.cart import Fulfilment

from .models import Order, OrderEvent, OrderStatus
from .signals import order_estimate_changed, order_status_changed

S = OrderStatus

# Which statuses each status can move to.
ALLOWED = {
    S.PENDING: {S.ACCEPTED, S.REJECTED, S.NOT_RESPONDED, S.CANCELLED},
    S.ACCEPTED: {S.READY, S.OUT_FOR_DELIVERY, S.CANCELLED},
    S.READY: {S.COMPLETED},
    S.OUT_FOR_DELIVERY: {S.COMPLETED},
}
ACTIVE = {S.PENDING, S.ACCEPTED, S.READY, S.OUT_FOR_DELIVERY}
# Accepted but not finished yet: these have a promised time (estimated_at).
IN_PROGRESS = {S.ACCEPTED, S.READY, S.OUT_FOR_DELIVERY}


class OrderStatusError(Exception):
    """The change isn't possible in the order's current status."""


def can_change(order: Order, to_status: str) -> bool:
    if to_status == S.READY and order.fulfilment != Fulfilment.PICKUP:
        return False
    if to_status == S.OUT_FOR_DELIVERY and order.fulfilment != Fulfilment.DELIVERY:
        return False
    return to_status in ALLOWED.get(order.status, set())


# --- Store staff --------------------------------------------------------------------


def order_accept(*, order: Order, actor: User | None, minutes: int, note: str = "") -> Order:
    """Accept and promise a time: ready for pickup, or arriving, in `minutes`."""
    if not 1 <= minutes <= 240:
        raise OrderStatusError(_("The estimate must be between 1 and 240 minutes."))
    now = timezone.now()
    order = _change_status(
        order,
        S.ACCEPTED,
        actor=actor,
        note=note,
        accepted_at=now,
        estimated_at=now + timedelta(minutes=minutes),
    )
    _schedule_auto_complete(order)
    return order


def order_accept_automatically(*, order_id: int) -> Order | None:
    """
    Run by a background task right after an order is placed, for stores that
    accept orders automatically: accepted with the store's default time.
    Does nothing if the store switched it off meanwhile, or someone already
    answered the order.
    """
    order = Order.objects.select_related("store").filter(pk=order_id, status=S.PENDING).first()
    if order is None or not order.store.auto_accept:
        return None
    store = order.store
    minutes = (
        store.default_delivery_minutes
        if order.fulfilment == Fulfilment.DELIVERY
        else store.default_pickup_minutes
    )
    try:
        return order_accept(
            order=order,
            actor=None,
            minutes=max(1, min(minutes, 240)),
            note=_("Accepted automatically."),
        )
    except OrderStatusError:
        return None  # answered (or cancelled) at the same moment


def order_reject(*, order: Order, actor: User, reason: str) -> Order:
    return _change_status(order, S.REJECTED, actor=actor, note=reason, rejection_reason=reason)


def order_mark_ready(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.READY, actor=actor)


def order_mark_out_for_delivery(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.OUT_FOR_DELIVERY, actor=actor)


def order_complete(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.COMPLETED, actor=actor, completed_at=timezone.now())


# Already out of every report and given back: a test order in these needs nothing.
FAILED = {S.REJECTED, S.NOT_RESPONDED, S.CANCELLED}


def order_cancel_as_test(*, order: Order, actor: User) -> Order:
    """
    HQ: an order placed only to try the site is cancelled, whatever its status
    (even completed), so the reports leave it out. Loyalty gives back the stamps
    and points it used and takes back what it earned. The customer gets no email
    or notification. The order stays, cancelled, with the reason in its history.
    """
    return _change_status(
        order,
        S.CANCELLED,
        actor=actor,
        note=_("Test order: cancelled by HQ."),
        allowed=lambda locked: locked.status not in FAILED,
        notify=False,
    )


def order_cancel_by_store(*, order: Order, actor: User, reason: str) -> Order:
    """Rare: the store can't finish an accepted order (e.g. a power cut)."""
    return _change_status(order, S.CANCELLED, actor=actor, note=reason, rejection_reason=reason)


def order_change_estimate(*, order: Order, actor: User, minutes: int) -> Order:
    """A new time, counted from now (shown on the tracking page; no email; a push if enabled)."""
    if not 1 <= minutes <= 240:
        raise OrderStatusError(_("The estimate must be between 1 and 240 minutes."))
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if order.status not in IN_PROGRESS:
            raise OrderStatusError(_("The time can only change after the order is accepted."))
        order.estimated_at = timezone.now() + timedelta(minutes=minutes)
        order.save(update_fields=["estimated_at", "updated_at"])
        OrderEvent.objects.create(
            order=order,
            event_type=OrderEvent.Type.ESTIMATE_CHANGED,
            estimated_at=order.estimated_at,
            actor=actor,
        )
        transaction.on_commit(lambda: order_estimate_changed.send(sender=Order, order=order))
    _schedule_auto_complete(order)
    return order


# --- Customer and system ---------------------------------------------------------------


def order_cancel_by_customer(*, order: Order) -> Order:
    """Customers may cancel only while the store hasn't accepted yet."""
    if order.status != S.PENDING:
        raise OrderStatusError(_("The order can't be cancelled any more. Please call the store."))
    return _change_status(order, S.CANCELLED, note=_("Cancelled by the customer."))


def order_expire_if_pending(*, order_id: int, now: datetime | None = None) -> Order | None:
    """
    Run by a background task at the order's accept_by time: if the store still
    hasn't answered, the order becomes "not responded". Does nothing if the
    store answered in time (or the deadline moved).
    """
    now = now or timezone.now()
    order = Order.objects.filter(pk=order_id, status=S.PENDING, accept_by__lte=now).first()
    if order is None:
        return None
    try:
        return _change_status(order, S.NOT_RESPONDED, note=_("No answer from the store in time."))
    except OrderStatusError:
        return None  # answered at the very last moment


def auto_complete_at(order: Order) -> datetime | None:
    """When an accepted order nobody finished becomes completed by itself."""
    if order.estimated_at is None:
        return None
    return order.estimated_at + timedelta(minutes=settings.ORDER_AUTO_COMPLETE_MINUTES)


def order_complete_if_overdue(*, order_id: int, now: datetime | None = None) -> Order | None:
    """
    Run by a background task an hour after the promised time: if staff never
    pressed "Completed", the order is completed now, so it leaves the board and
    the customer's page stops saying "on the way". Does nothing if the order
    was finished meanwhile, or its time moved later (a new task is waiting).
    """
    now = now or timezone.now()

    def still_overdue(order: Order) -> bool:
        deadline = auto_complete_at(order)
        return order.status in IN_PROGRESS and deadline is not None and deadline <= now

    order = Order.objects.filter(pk=order_id).first()
    if order is None or not still_overdue(order):
        return None
    try:
        return _change_status(
            order,
            S.COMPLETED,
            note=_("Completed automatically."),
            allowed=still_overdue,
            completed_at=now,
        )
    except OrderStatusError:
        return None  # changed at the very last moment


def orders_close_overdue(*, store=None, now: datetime | None = None) -> int:
    """
    Safety net for the per-order tasks (e.g. if a task was lost):
    - pending orders past their 10 minutes become "not responded",
    - orders in progress an hour past their promised time become "completed".
    Safe to run any time; returns how many orders changed.
    """
    now = now or timezone.now()
    orders = Order.objects.all() if store is None else Order.objects.filter(store=store)
    to_expire = orders.filter(status=S.PENDING, accept_by__lte=now)
    to_complete = orders.filter(
        status__in=IN_PROGRESS,
        estimated_at__lte=now - timedelta(minutes=settings.ORDER_AUTO_COMPLETE_MINUTES),
    )
    expired = [
        order_expire_if_pending(order_id=pk, now=now)
        for pk in to_expire.values_list("id", flat=True)
    ]
    completed = [
        order_complete_if_overdue(order_id=pk, now=now)
        for pk in to_complete.values_list("id", flat=True)
    ]
    return sum(1 for order in [*expired, *completed] if order is not None)


def _schedule_auto_complete(order: Order) -> None:
    """After the transaction commits, queue the auto-complete check (see tasks.py)."""
    from .tasks import complete_order_if_overdue  # tasks.py imports this module

    run_after = auto_complete_at(order)
    transaction.on_commit(
        lambda: complete_order_if_overdue.using(run_after=run_after).enqueue(order.id)
    )


# --- The single place where statuses change ---------------------------------------------


def _change_status(
    order: Order,
    to_status: str,
    *,
    actor: User | None = None,
    note: str = "",
    allowed: Callable[[Order], bool] | None = None,
    notify: bool = True,
    **fields,
) -> Order:
    """
    `allowed` replaces the usual status-flow check, for system changes with
    their own rule (auto-complete). It sees the order after locking it.
    `notify=False` tells listeners not to email or notify the customer.
    """
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if not (allowed(order) if allowed else can_change(order, to_status)):
            raise OrderStatusError(
                _("This order can't go from “%(from)s” to “%(to)s”.")
                % {"from": order.get_status_display(), "to": S(to_status).label}
            )
        from_status = order.status
        order.status = to_status
        for name, value in fields.items():
            setattr(order, name, value)
        order.save(update_fields=["status", "updated_at", *fields])
        OrderEvent.objects.create(
            order=order,
            event_type=OrderEvent.Type.STATUS_CHANGED,
            from_status=from_status,
            to_status=to_status,
            estimated_at=order.estimated_at if to_status == S.ACCEPTED else None,
            actor=actor,
            note=note,
        )
    transaction.on_commit(
        lambda: order_status_changed.send(
            sender=Order,
            order=order,
            from_status=from_status,
            to_status=to_status,
            notify=notify,
        )
    )
    return order
