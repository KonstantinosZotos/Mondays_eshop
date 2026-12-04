"""
What happens to an order after it is placed: the store accepts or rejects it,
marks it ready / out for delivery / completed, the customer may cancel while
it is pending, and orders nobody answers are cancelled after 10 minutes.

Every change goes through _change_status(), which:
- locks the order row while changing it (select_for_update), so two changes
  at the same moment (staff accepting just as the 10 minutes run out) can't
  both win,
- refuses changes the status flow doesn't allow,
- records an OrderEvent (who, when, what),
- announces the change after the transaction is committed (order_status_changed).
"""

from datetime import datetime, timedelta

from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.cart import Fulfilment

from .models import Order, OrderEvent, OrderStatus
from .signals import order_status_changed

S = OrderStatus

# Which statuses each status can move to.
ALLOWED = {
    S.PENDING: {S.ACCEPTED, S.REJECTED, S.NOT_RESPONDED, S.CANCELLED},
    S.ACCEPTED: {S.READY, S.OUT_FOR_DELIVERY, S.CANCELLED},
    S.READY: {S.COMPLETED},
    S.OUT_FOR_DELIVERY: {S.COMPLETED},
}
ACTIVE = {S.PENDING, S.ACCEPTED, S.READY, S.OUT_FOR_DELIVERY}


class OrderStatusError(Exception):
    """The change isn't possible in the order's current status."""


def can_change(order: Order, to_status: str) -> bool:
    if to_status == S.READY and order.fulfilment != Fulfilment.PICKUP:
        return False
    if to_status == S.OUT_FOR_DELIVERY and order.fulfilment != Fulfilment.DELIVERY:
        return False
    return to_status in ALLOWED.get(order.status, set())


# --- Store staff --------------------------------------------------------------------


def order_accept(*, order: Order, actor: User, minutes: int) -> Order:
    """Accept and promise a time: ready for pickup, or arriving, in `minutes`."""
    if not 1 <= minutes <= 240:
        raise OrderStatusError(_("The estimate must be between 1 and 240 minutes."))
    now = timezone.now()
    return _change_status(
        order,
        S.ACCEPTED,
        actor=actor,
        accepted_at=now,
        estimated_at=now + timedelta(minutes=minutes),
    )


def order_reject(*, order: Order, actor: User, reason: str) -> Order:
    return _change_status(order, S.REJECTED, actor=actor, note=reason, rejection_reason=reason)


def order_mark_ready(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.READY, actor=actor)


def order_mark_out_for_delivery(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.OUT_FOR_DELIVERY, actor=actor)


def order_complete(*, order: Order, actor: User) -> Order:
    return _change_status(order, S.COMPLETED, actor=actor, completed_at=timezone.now())


def order_cancel_by_store(*, order: Order, actor: User, reason: str) -> Order:
    """Rare: the store can't finish an accepted order (e.g. a power cut)."""
    return _change_status(order, S.CANCELLED, actor=actor, note=reason, rejection_reason=reason)


def order_change_estimate(*, order: Order, actor: User, minutes: int) -> Order:
    """A new time, counted from now (shown on the tracking page; no email)."""
    if not 1 <= minutes <= 240:
        raise OrderStatusError(_("The estimate must be between 1 and 240 minutes."))
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if order.status not in {S.ACCEPTED, S.READY, S.OUT_FOR_DELIVERY}:
            raise OrderStatusError(_("The time can only change after the order is accepted."))
        order.estimated_at = timezone.now() + timedelta(minutes=minutes)
        order.save(update_fields=["estimated_at", "updated_at"])
        OrderEvent.objects.create(
            order=order,
            event_type=OrderEvent.Type.ESTIMATE_CHANGED,
            estimated_at=order.estimated_at,
            actor=actor,
        )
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


def orders_expire_overdue(*, store=None, now: datetime | None = None) -> int:
    """
    Safety net for the per-order task: mark every pending order past its
    deadline as "not responded" (e.g. if a task was lost). Safe to run any
    time; returns how many orders changed.
    """
    now = now or timezone.now()
    overdue = Order.objects.filter(status=S.PENDING, accept_by__lte=now)
    if store is not None:
        overdue = overdue.filter(store=store)
    return sum(
        1
        for order_id in overdue.values_list("id", flat=True)
        if order_expire_if_pending(order_id=order_id, now=now)
    )


# --- The single place where statuses change ---------------------------------------------


def _change_status(
    order: Order, to_status: str, *, actor: User | None = None, note: str = "", **fields
) -> Order:
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if not can_change(order, to_status):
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
            sender=Order, order=order, from_status=from_status, to_status=to_status
        )
    )
    return order
