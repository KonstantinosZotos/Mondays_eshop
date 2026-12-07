"""
Sending accepted orders to xqpos, safely:

- Each order is sent by the worker (tasks.send_to_xqpos), never in the
  request, so accepting an order never waits for xqpos.
- If xqpos doesn't answer (the store's POS is offline, a timeout), the worker
  tries again after 1, 2, 5 and 10 minutes, then shows "not sent" in the
  portal, where staff can press "send again".
- An attempt that failed may still have reached xqpos (e.g. the answer was
  lost). So before any new attempt we ask xqpos for the order by its
  reference (load?ref=<our number>): an order is never entered twice.
- Orders with products xqpos can't take yet are not sent: the portal says to
  enter them by hand, and which products are the reason.
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.orders.models import Order, OrderStatus

from . import client
from .models import PosOrder
from .payload import order_payload, unsendable_items

RETRY_AFTER_MINUTES = (1, 2, 5, 10)  # after the 1st, 2nd... failed attempt; then "not sent"
# A "sending" that lasts this long was cut off (e.g. the worker restarted mid-call).
STUCK_AFTER = timedelta(minutes=5)
NOT_SENDABLE_ANY_MORE = {OrderStatus.REJECTED, OrderStatus.NOT_RESPONDED, OrderStatus.CANCELLED}

S = PosOrder.Status


class PosRetryError(Exception):
    """There is nothing to send again (already sent, being sent, or to enter by hand)."""


def can_retry(pos: PosOrder, now=None) -> bool:
    """Not sent, or a sending that was cut off: staff may send it again."""
    now = now or timezone.now()
    stuck = pos.status == S.SENDING and pos.updated_at < now - STUCK_AFTER
    return pos.status == S.FAILED or stuck


def pos_order_queue(*, order: Order) -> PosOrder | None:
    """Called when the store accepts an order: queue it, if the store sends to xqpos."""
    if not order.store.sends_to_xqpos:
        return None
    pos, created = PosOrder.objects.get_or_create(order=order)
    if created:
        _enqueue(order.pk)
    return pos


def pos_order_retry(*, order: Order, now=None) -> PosOrder:
    """Staff pressed "send again" on an order that wasn't sent."""
    now = now or timezone.now()
    with transaction.atomic():
        pos = PosOrder.objects.select_for_update().filter(order=order).first()
        if pos is None:
            raise PosRetryError("This order isn't sent to xqpos.")
        if not can_retry(pos, now):
            raise PosRetryError("Nothing to send again.")
        if pos.status == S.SENDING:
            pos.attempts += 1  # the cut-off attempt may have reached xqpos: check first
        pos.status = S.QUEUED
        pos.save(update_fields=["status", "attempts", "updated_at"])
    _enqueue(order.pk)
    return pos


def pos_order_send(*, order_id: int) -> PosOrder | None:
    """One sending attempt (run by the worker). Does nothing unless the order is queued."""
    with transaction.atomic():
        pos = PosOrder.objects.select_for_update().filter(order_id=order_id).first()
        if pos is None or pos.status != S.QUEUED:
            return None  # sent meanwhile, or another worker has it
        pos.status = S.SENDING
        pos.save(update_fields=["status", "updated_at"])
    maybe_reached_xqpos = pos.attempts > 0

    order = (
        Order.objects.select_related("store")
        .prefetch_related("items__product", "items__modifiers", "discounts")
        .get(pk=order_id)
    )
    if order.status in NOT_SENDABLE_ANY_MORE:
        return _finish(pos, S.FAILED, error="The order was cancelled before it was sent.")
    missing = unsendable_items(order)
    if missing:
        return _finish(pos, S.MANUAL, error=", ".join(missing))

    try:
        answer = None
        if maybe_reached_xqpos:
            found = client.load_by_ref(order.store, order.number)
            if found and found.get("status") != "CANCELED":
                answer = found  # the earlier attempt did reach xqpos
        if answer is None:
            answer = client.send(order.store, order_payload(order))
    except client.XqposError as error:
        pos.attempts += 1
        if error.retry and pos.attempts <= len(RETRY_AFTER_MINUTES):
            delay = timedelta(minutes=RETRY_AFTER_MINUTES[pos.attempts - 1])
            _enqueue(order_id, run_after=timezone.now() + delay)
            return _finish(pos, S.QUEUED, error=str(error))
        return _finish(pos, S.FAILED, error=str(error))

    pos.xqpos_id = str(answer.get("id", ""))[:64]
    pos.xqpos_number = str(answer.get("nr", ""))[:20]
    pos.sent_at = timezone.now()
    return _finish(pos, S.SENT, error="")


def _finish(pos: PosOrder, status: str, *, error: str) -> PosOrder:
    pos.status = status
    pos.error = error
    pos.save()
    return pos


def _enqueue(order_id: int, run_after=None) -> None:
    from .tasks import send_to_xqpos  # tasks.py imports this module

    task = send_to_xqpos.using(run_after=run_after) if run_after else send_to_xqpos
    transaction.on_commit(lambda: task.enqueue(order_id))
