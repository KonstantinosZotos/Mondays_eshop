"""HQ cancels orders placed only to try the site ("test orders"), from admin."""

import pytest
from django.tasks import default_task_backend
from django.urls import reverse

from apps.loyalty.models import (
    PointsTransaction,
    StampCard,
    StampCardProgram,
    StampTransaction,
)
from apps.loyalty.services import account_for
from apps.orders import workflow
from apps.orders.models import Order, OrderEvent
from apps.orders.tests.factories import make_order

pytestmark = pytest.mark.django_db
CHANGELIST = reverse("admin:orders_order_changelist")


@pytest.fixture
def program():
    return StampCardProgram.objects.create(name_el="Κάρτα", is_active=True, stamps_required=5)


def a_test_order(user, program, *, status="completed", balance=6):
    """
    A completed test order that used a full card (5 stamps) and earned 2 stamps,
    20 points and the 50-point welcome bonus. The card now has `balance` stamps.
    """
    order = make_order(status=status, user=user)
    card = StampCard.objects.create(program=program, user=user, stamps_balance=balance)
    StampTransaction.objects.create(card=card, kind="redeem", stamps=-5, order=order)
    StampTransaction.objects.create(card=card, kind="earn", stamps=2, order=order)
    account = account_for(user)
    account.points_balance = 100
    account.save()
    PointsTransaction.objects.create(account=account, kind="earn", points=20, order=order)
    PointsTransaction.objects.create(account=account, kind="welcome", points=50, order=order)
    return order


def cancel(order, admin_user, callbacks):
    default_task_backend.clear()
    with callbacks(execute=True):
        return workflow.order_cancel_as_test(order=order, actor=admin_user)


def test_a_completed_test_order_is_cancelled_and_the_loyalty_put_right(
    user, program, admin_user, django_capture_on_commit_callbacks
):
    order = a_test_order(user, program, balance=6)

    cancel(order, admin_user, django_capture_on_commit_callbacks)

    order.refresh_from_db()
    assert order.status == "cancelled"
    event = order.events.filter(event_type=OrderEvent.Type.STATUS_CHANGED).get()
    assert (event.from_status, event.to_status, event.actor) == (
        "completed",
        "cancelled",
        admin_user,
    )
    assert "Test order" in event.note
    # 6 stamps + 5 used given back - 2 earned taken back
    assert StampCard.objects.get(user=user).stamps_balance == 9
    assert sorted(order.stamp_transactions.values_list("kind", "stamps")) == [
        ("adjust", -2),
        ("earn", 2),
        ("redeem", -5),
        ("reverse", 5),
    ]
    # 100 points - 70 earned with the order (and its welcome bonus)
    assert account_for(user).points_balance == 30
    # The customer hears nothing about it.
    sent = {r.task.name for r in default_task_backend.results}
    assert not sent & {"send_order_email", "send_order_push"}


def test_taking_back_never_leaves_a_card_below_zero(
    user, program, admin_user, django_capture_on_commit_callbacks
):
    order = a_test_order(user, program, balance=0)
    order.stamp_transactions.filter(kind="redeem").delete()  # earned only, already used up

    cancel(order, admin_user, django_capture_on_commit_callbacks)

    assert StampCard.objects.get(user=user).stamps_balance == 0


def test_a_test_order_still_in_progress_can_be_cancelled_too(
    user, program, admin_user, django_capture_on_commit_callbacks
):
    order = make_order(status="accepted", user=user)

    cancel(order, admin_user, django_capture_on_commit_callbacks)

    order.refresh_from_db()
    assert order.status == "cancelled"


@pytest.mark.parametrize("status", ["rejected", "not_responded", "cancelled"])
def test_orders_that_already_failed_are_left_alone(user, admin_user, status):
    order = make_order(status=status, user=user)
    with pytest.raises(workflow.OrderStatusError):
        workflow.order_cancel_as_test(order=order, actor=admin_user)


def test_the_admin_action_asks_first_then_cancels(
    admin_client, user, program, django_capture_on_commit_callbacks
):
    order = a_test_order(user, program)
    rejected = make_order(status="rejected")
    form = {"action": "cancel_as_test", "_selected_action": [order.pk, rejected.pk]}

    page = admin_client.post(CHANGELIST, form)

    assert page.status_code == 200  # the confirmation page: nothing changed yet
    text = page.content.decode()
    assert f"#{order.number}" in text
    assert f"#{rejected.number}" in text  # listed as "nothing to do"
    order.refresh_from_db()
    assert order.status == "completed"

    with django_capture_on_commit_callbacks(execute=True):
        done = admin_client.post(CHANGELIST, {**form, "confirm": "yes"}, follow=True)

    assert done.status_code == 200
    order.refresh_from_db()
    assert order.status == "cancelled"
    assert Order.objects.get(pk=rejected.pk).status == "rejected"
