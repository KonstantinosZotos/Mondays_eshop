"""What happens after an order is placed: the store's answers, cancelling, the deadlines."""

from datetime import timedelta

import pytest
from django.tasks import default_task_backend
from django.urls import reverse
from django.utils import timezone

from apps.orders import workflow
from apps.orders.models import OrderEvent, OrderStatus
from apps.orders.signals import order_status_changed
from apps.orders.tasks import complete_order_if_overdue, expire_order_if_pending
from apps.orders.tests.factories import make_order
from apps.orders.workflow import OrderStatusError
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db


@pytest.fixture
def staff(django_user_model):
    return django_user_model.objects.create_user(
        email="staff@mondayscafe.gr", password="x", is_staff=True
    )


def test_accepting_sets_the_estimate_and_records_who(staff):
    order = make_order()

    order = workflow.order_accept(order=order, actor=staff, minutes=25)

    assert order.status == OrderStatus.ACCEPTED
    assert abs(order.estimated_at - (timezone.now() + timedelta(minutes=25))) < timedelta(seconds=5)
    event = order.events.last()
    assert (event.from_status, event.to_status, event.actor) == ("pending", "accepted", staff)


def test_the_flow_for_delivery_and_pickup(staff):
    delivery, pickup = make_order(fulfilment="delivery"), make_order(fulfilment="pickup")
    for order in (delivery, pickup):
        workflow.order_accept(order=order, actor=staff, minutes=20)

    with pytest.raises(OrderStatusError):
        workflow.order_mark_ready(order=delivery, actor=staff)  # "ready" is for pickup
    with pytest.raises(OrderStatusError):
        workflow.order_mark_out_for_delivery(order=pickup, actor=staff)

    workflow.order_mark_out_for_delivery(order=delivery, actor=staff)
    workflow.order_mark_ready(order=pickup, actor=staff)
    assert workflow.order_complete(order=delivery, actor=staff).completed_at is not None
    assert workflow.order_complete(order=pickup, actor=staff).status == OrderStatus.COMPLETED


@pytest.mark.parametrize("status", ["rejected", "cancelled", "completed", "not_responded"])
def test_finished_orders_cannot_change(staff, status):
    order = make_order(status=status)
    with pytest.raises(OrderStatusError):
        workflow.order_accept(order=order, actor=staff, minutes=10)


def test_estimate_limits_and_changes(staff):
    order = make_order()
    with pytest.raises(OrderStatusError):
        workflow.order_accept(order=order, actor=staff, minutes=0)
    with pytest.raises(OrderStatusError):
        workflow.order_change_estimate(order=order, actor=staff, minutes=30)  # not accepted yet

    workflow.order_accept(order=order, actor=staff, minutes=20)
    order = workflow.order_change_estimate(order=order, actor=staff, minutes=40)

    assert order.events.last().event_type == OrderEvent.Type.ESTIMATE_CHANGED


def test_status_changes_are_announced_after_commit(staff, django_capture_on_commit_callbacks):
    received = []
    listener = lambda sender, order, from_status, to_status, **kw: received.append(to_status)  # noqa: E731
    order_status_changed.connect(listener)
    try:
        with django_capture_on_commit_callbacks(execute=True):
            workflow.order_reject(order=make_order(), actor=staff, reason="Out of milk")
    finally:
        order_status_changed.disconnect(listener)
    assert received == ["rejected"]


# --- Customer cancelling ---------------------------------------------------------------


def test_customer_can_cancel_only_while_pending(api_client, staff):
    pending, accepted = make_order(), make_order()
    workflow.order_accept(order=accepted, actor=staff, minutes=20)

    ok = api_client.post(reverse("orders:cancel", args=[pending.public_id]))
    refused = api_client.post(
        reverse("orders:cancel", args=[accepted.public_id]), HTTP_ACCEPT_LANGUAGE="en"
    )

    assert ok.status_code == 200
    assert ok.json()["status"] == "cancelled"
    assert ok.json()["can_cancel"] is False
    assert refused.status_code == 400
    assert refused.json()["code"] == "cannot_cancel"


# --- The 10 minutes --------------------------------------------------------------------


def test_placing_an_order_schedules_its_expiry(api_client, django_capture_on_commit_callbacks):
    from apps.catalog.tests.factories import make_freddo
    from apps.orders.tests.test_place_order import checkout, line  # reuse the checkout data
    from apps.stores.tests.factories import make_store, make_zone

    store = make_store()
    make_zone(store)
    freddo = make_freddo(store)
    default_task_backend.clear()

    with django_capture_on_commit_callbacks(execute=True):
        api_client.post(
            reverse("orders:create"),
            checkout(freddo, lines=[line(freddo, "Medium")]),
            format="json",
        )

    expiry = [r for r in default_task_backend.results if r.task.name == "expire_order_if_pending"]
    assert len(expiry) == 1
    assert expiry[0].task.run_after is not None  # runs at accept_by, not now


def test_unanswered_order_becomes_not_responded():
    order = make_order(accept_by=timezone.now() - timedelta(seconds=1))

    expire_order_if_pending.call(order.id)

    order.refresh_from_db()
    assert order.status == OrderStatus.NOT_RESPONDED
    assert order.events.last().actor is None  # done by the system


def test_answered_order_is_left_alone(staff):
    order = make_order(accept_by=timezone.now() - timedelta(seconds=1))
    workflow.order_accept(order=order, actor=staff, minutes=20)

    assert workflow.order_expire_if_pending(order_id=order.id) is None
    order.refresh_from_db()
    assert order.status == OrderStatus.ACCEPTED


def test_safety_net_closes_every_overdue_order(staff):
    past = timezone.now() - timedelta(minutes=1)
    overdue, answered, fresh = make_order(accept_by=past), make_order(accept_by=past), make_order()
    workflow.order_accept(order=answered, actor=staff, minutes=10)
    forgotten = in_progress(estimated_minutes_ago=61)
    on_time = in_progress(estimated_minutes_ago=59)

    assert workflow.orders_close_overdue() == 2
    for order, status in [
        (overdue, "not_responded"),
        (answered, "accepted"),
        (fresh, "pending"),
        (forgotten, "completed"),
        (on_time, "accepted"),
    ]:
        order.refresh_from_db()
        assert order.status == status


def test_order_is_not_expired_before_its_deadline():
    order = make_order()  # accept_by is 10 minutes away

    assert workflow.order_expire_if_pending(order_id=order.id) is None


# --- Auto-complete an hour after the promised time ---------------------------------------


def auto_complete_tasks():
    return [r for r in default_task_backend.results if r.task.name == "complete_order_if_overdue"]


def in_progress(*, estimated_minutes_ago: int, status: str = "accepted", **fields):
    """An accepted order whose promised time was `estimated_minutes_ago` minutes ago."""
    now = timezone.now()
    return make_order(
        status=status,
        accepted_at=now - timedelta(minutes=estimated_minutes_ago + 15),
        estimated_at=now - timedelta(minutes=estimated_minutes_ago),
        **fields,
    )


@pytest.mark.parametrize(
    ("status", "fulfilment"),
    [("accepted", "delivery"), ("ready", "pickup"), ("out_for_delivery", "delivery")],
)
def test_forgotten_order_is_completed_an_hour_after_its_time(status, fulfilment):
    order = in_progress(estimated_minutes_ago=61, status=status, fulfilment=fulfilment)

    complete_order_if_overdue.call(order.id)

    order.refresh_from_db()
    assert order.status == OrderStatus.COMPLETED
    assert order.completed_at is not None
    event = order.events.last()
    assert (event.from_status, event.actor) == (status, None)  # done by the system
    assert event.note == "Ολοκληρώθηκε αυτόματα."  # in Greek, for the store


def test_order_is_not_completed_before_the_hour():
    order = in_progress(estimated_minutes_ago=59)

    assert workflow.order_complete_if_overdue(order_id=order.id) is None
    order.refresh_from_db()
    assert order.status == OrderStatus.ACCEPTED


def test_a_later_estimate_moves_the_auto_complete(staff, django_capture_on_commit_callbacks):
    order = workflow.order_accept(order=make_order(), actor=staff, minutes=10)
    default_task_backend.clear()

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_change_estimate(order=order, actor=staff, minutes=30)

    # The task queued at accept still runs at its old time, but finds the order not due.
    old_deadline = timezone.now() + timedelta(minutes=10 + 60)
    assert workflow.order_complete_if_overdue(order_id=order.id, now=old_deadline) is None
    # A new task waits for the new time.
    (queued,) = auto_complete_tasks()
    assert queued.task.run_after - timezone.now() > timedelta(minutes=89)


def test_accepting_queues_the_auto_complete(staff, django_capture_on_commit_callbacks):
    default_task_backend.clear()

    with django_capture_on_commit_callbacks(execute=True):
        order = workflow.order_accept(order=make_order(), actor=staff, minutes=20)

    (queued,) = auto_complete_tasks()
    assert queued.task.run_after == order.estimated_at + timedelta(minutes=60)


@pytest.mark.parametrize("status", ["completed", "cancelled", "rejected"])
def test_finished_orders_are_not_auto_completed(status):
    order = in_progress(estimated_minutes_ago=120, status=status)

    assert workflow.order_complete_if_overdue(order_id=order.id) is None


# --- Admin buttons ---------------------------------------------------------------------


def test_staff_accept_and_reject_from_admin(admin_client):
    to_accept, to_reject = make_order(), make_order()

    admin_client.post(
        reverse("admin:orders_order_action", args=[to_accept.pk, "accept"]), {"minutes": "15"}
    )
    admin_client.post(
        reverse("admin:orders_order_action", args=[to_reject.pk, "reject"]),
        {"reason": "Closing early"},
    )

    to_accept.refresh_from_db()
    to_reject.refresh_from_db()
    assert to_accept.status == "accepted"
    assert (to_reject.status, to_reject.rejection_reason) == ("rejected", "Closing early")


def test_admin_order_page_shows_the_actions(admin_client):
    order = make_order()

    page = admin_client.get(reverse("admin:orders_order_change", args=[order.pk])).content.decode()

    action = reverse("admin:orders_order_action", args=[order.pk, "accept"])
    assert action in page
    # The action forms must not be inside the admin's own form (nested forms don't work).
    assert page.index(action) < page.index('id="order_form"')


def test_admin_actions_require_post(admin_client):
    order = make_order()
    response = admin_client.get(reverse("admin:orders_order_action", args=[order.pk, "accept"]))
    assert response.status_code == 405


# --- Automatic acceptance ---------------------------------------------------------------


def test_placing_an_order_at_a_store_that_accepts_automatically_queues_the_acceptance(
    api_client, django_capture_on_commit_callbacks
):
    from apps.catalog.tests.factories import make_freddo
    from apps.orders.tests.test_place_order import checkout, line
    from apps.stores.tests.factories import make_zone

    store = make_store(auto_accept=True)
    make_zone(store)
    freddo = make_freddo(store)
    default_task_backend.clear()

    with django_capture_on_commit_callbacks(execute=True):
        api_client.post(
            reverse("orders:create"),
            checkout(freddo, lines=[line(freddo, "Medium")]),
            format="json",
        )

    names = [r.task.name for r in default_task_backend.results]
    assert names.count("accept_order_automatically") == 1


@pytest.mark.parametrize("fulfilment, minutes", [("delivery", 40), ("pickup", 12)])
def test_automatic_acceptance_uses_the_default_time(fulfilment, minutes):
    store = make_store(
        slug=f"auto-{fulfilment}",
        auto_accept=True,
        default_delivery_minutes=40,
        default_pickup_minutes=12,
    )
    order = make_order(store=store, fulfilment=fulfilment)

    accepted = workflow.order_accept_automatically(order_id=order.id)

    assert accepted.status == OrderStatus.ACCEPTED
    assert accepted.estimated_at - accepted.accepted_at == timedelta(minutes=minutes)
    event = accepted.events.last()
    assert event.actor is None and event.note


def test_automatic_acceptance_does_nothing_if_switched_off_or_already_answered():
    store = make_store(slug="manual-store")
    switched_off = make_order(store=store)
    assert workflow.order_accept_automatically(order_id=switched_off.id) is None

    store.auto_accept = True
    store.save()
    rejected = make_order(store=store, status=OrderStatus.REJECTED)
    assert workflow.order_accept_automatically(order_id=rejected.id) is None
