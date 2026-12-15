"""The store portal API: who can see and do what, and each screen's data."""

from datetime import datetime, time, timedelta

import pytest
import time_machine
from django.urls import reverse
from django.utils import timezone

from apps.catalog.tests.factories import make_freddo
from apps.orders.tests.factories import make_order
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import StoreMembership
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db

NOON = datetime(2026, 12, 7, 12, 0, tzinfo=STORE_TIMEZONE)


@pytest.fixture
def kallithea():
    return make_store(slug="kallithea", open_every_day=(time(7), time(21)))


@pytest.fixture
def tavros():
    return make_store(slug="tavros")


@pytest.fixture
def staff_client(api_client, django_user_model, kallithea):
    """A staff member of Kallithea, logged in."""
    staff = django_user_model.objects.create_user(email="eleni@mondayscafe.gr", password="x")
    StoreMembership.objects.create(user=staff, store=kallithea)
    api_client.force_authenticate(staff)
    api_client.user = staff
    return api_client


# --- Access ------------------------------------------------------------------------------


def test_login_is_required(api_client, kallithea):
    assert api_client.get(reverse("portal:board", args=["kallithea"])).status_code == 401


def test_staff_see_only_their_store(staff_client, kallithea, tavros):
    other_order = make_order(store=tavros)

    stores = staff_client.get(reverse("portal:stores")).json()
    other_board = staff_client.get(reverse("portal:board", args=["tavros"]))
    other_action = staff_client.post(
        reverse("portal:order-action", args=[other_order.public_id, "accept"]), {"minutes": 10}
    )

    assert [store["slug"] for store in stores] == ["kallithea"]
    assert other_board.status_code == 403
    assert other_action.status_code == 403


def test_customers_cannot_use_the_portal(auth_client, kallithea):
    assert auth_client.get(reverse("portal:board", args=["kallithea"])).status_code == 403
    assert auth_client.get(reverse("portal:stores")).json() == []


def test_hq_sees_every_store(admin_client, kallithea, tavros):
    slugs = [store["slug"] for store in admin_client.get(reverse("portal:stores")).json()]
    assert set(slugs) >= {"kallithea", "tavros"}


# --- Orders board --------------------------------------------------------------------------


def test_board_shows_active_and_todays_orders_with_actions(
    staff_client, kallithea, django_assert_max_num_queries
):
    pending = make_order(store=kallithea, fulfilment="pickup")
    two_days_ago = timezone.now() - timedelta(days=2)
    make_order(store=kallithea, status="completed", placed_at=two_days_ago)  # hidden: not today

    # A fixed number whatever the number of orders (the overdue check costs 2)
    with django_assert_max_num_queries(10):
        body = staff_client.get(reverse("portal:board", args=["kallithea"])).json()

    assert body["server_time"]
    assert body["store"]["slug"] == "kallithea"
    assert [order["number"] for order in body["orders"]] == [pending.number]
    order = body["orders"][0]
    assert order["customer_phone"] == "+306912345678"
    assert order["actions"] == ["accept", "reject", "cancel"]
    assert order["items"][0]["product_name"] == "Φρέντο Εσπρέσο"


def test_board_never_shows_an_overdue_order_as_new(staff_client, kallithea):
    make_order(store=kallithea, accept_by=timezone.now() - timedelta(minutes=1))

    order = staff_client.get(reverse("portal:board", args=["kallithea"])).json()["orders"][0]

    assert order["status"] == "not_responded"
    assert order["actions"] == []


def test_accept_then_ready_then_complete(staff_client, kallithea):
    order = make_order(store=kallithea, fulfilment="pickup")
    act = lambda action, **data: staff_client.post(  # noqa: E731
        reverse("portal:order-action", args=[order.public_id, action]), data, format="json"
    )

    accepted = act("accept", minutes=15).json()
    assert accepted["status"] == "accepted"
    assert accepted["actions"] == ["ready", "cancel", "estimate"]
    assert act("ready").json()["status"] == "ready"
    assert act("complete").json()["status"] == "completed"
    assert order.events.filter(actor=staff_client.user).count() == 3


def test_invalid_actions(staff_client, kallithea):
    order = make_order(store=kallithea, fulfilment="pickup")
    url = lambda action: reverse("portal:order-action", args=[order.public_id, action])  # noqa: E731

    assert staff_client.post(url("accept"), {}, format="json").status_code == 400  # no minutes
    assert staff_client.post(url("out_for_delivery")).status_code == 400  # pickup order
    assert staff_client.post(url("fly")).status_code == 404


# --- Pause ---------------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_pause_for_minutes_or_until_closing_and_resume(staff_client, kallithea, api_client):
    pause = reverse("portal:pause", args=["kallithea"])

    paused = staff_client.post(pause, {"minutes": 30}, format="json").json()
    assert (paused["status"], paused["paused_until"]) == ("paused", "2026-12-07T12:30:00+02:00")

    until_closing = staff_client.post(pause, {"minutes": None}, format="json").json()
    assert until_closing["paused_until"] == "2026-12-07T21:00:00+02:00"  # closes at 21:00

    resumed = staff_client.post(reverse("portal:resume", args=["kallithea"])).json()
    assert (resumed["status"], resumed["paused_until"]) == ("open", None)


def test_pause_limits(staff_client, kallithea):
    pause = reverse("portal:pause", args=["kallithea"])
    assert staff_client.post(pause, {"minutes": 0}, format="json").status_code == 400
    assert staff_client.post(pause, {"minutes": 500}, format="json").status_code == 400


# --- Closing pickup or delivery ----------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_staff_close_and_reopen_delivery_and_pickup(staff_client, kallithea):
    url = reverse("portal:fulfilment", args=["kallithea"])

    no_delivery = staff_client.post(url, {"delivery": False}, format="json").json()
    assert (no_delivery["offers_delivery"], no_delivery["offers_pickup"]) == (False, True)
    assert no_delivery["status"] == "open"  # pickup still works

    nothing = staff_client.post(url, {"pickup": False}, format="json").json()
    assert (nothing["offers_pickup"], nothing["status"]) == (False, "paused")

    # No time limit: still closed hours later, until someone opens it again.
    with time_machine.travel(NOON + timedelta(hours=20)):
        board = staff_client.get(reverse("portal:board", args=["kallithea"])).json()
    assert (board["store"]["offers_pickup"], board["store"]["offers_delivery"]) == (False, False)

    both = staff_client.post(url, {"pickup": True, "delivery": True}, format="json").json()
    assert (both["offers_pickup"], both["offers_delivery"], both["status"]) == (True, True, "open")


def test_closing_needs_a_choice_and_only_for_your_store(staff_client, kallithea, tavros):
    assert (
        staff_client.post(
            reverse("portal:fulfilment", args=["kallithea"]), {}, format="json"
        ).status_code
        == 400
    )
    other = staff_client.post(
        reverse("portal:fulfilment", args=["tavros"]), {"delivery": False}, format="json"
    )
    assert other.status_code == 403
    tavros.refresh_from_db()
    assert tavros.offers_delivery


# --- Automatic acceptance and the xqpos POS --------------------------------------------------


def test_board_tells_which_orders_were_accepted_automatically(staff_client, kallithea):
    from apps.orders import workflow

    kallithea.auto_accept = True
    kallithea.save()
    automatic = make_order(store=kallithea)
    workflow.order_accept_automatically(order_id=automatic.id)
    by_staff = make_order(store=kallithea)
    workflow.order_accept(order=by_staff, actor=staff_client.user, minutes=10)

    board = staff_client.get(reverse("portal:board", args=["kallithea"])).json()

    flags = {order["number"]: order["auto_accepted"] for order in board["orders"]}
    assert flags == {automatic.number: True, by_staff.number: False}


def test_staff_switch_automatic_acceptance_on_and_off(staff_client, kallithea, tavros):
    url = reverse("portal:auto-accept", args=["kallithea"])

    assert staff_client.post(url, {"enabled": True}, format="json").json()["auto_accept"] is True
    kallithea.refresh_from_db()
    assert kallithea.auto_accept
    assert staff_client.post(url, {"enabled": False}, format="json").json()["auto_accept"] is False
    assert staff_client.post(url, {}, format="json").status_code == 400
    other = reverse("portal:auto-accept", args=["tavros"])
    assert staff_client.post(other, {"enabled": True}, format="json").status_code == 403


def test_board_shows_the_pos_sending_and_staff_send_again(
    staff_client, kallithea, django_capture_on_commit_callbacks
):
    from apps.xqpos.models import PosOrder

    not_sent = make_order(store=kallithea, status="accepted")
    PosOrder.objects.create(order=not_sent, status="failed", error="HTTP 502", attempts=5)
    make_order(store=kallithea)  # pending: not sent yet, no POS row
    board = staff_client.get(reverse("portal:board", args=["kallithea"])).json()

    by_number = {order["number"]: order for order in board["orders"]}
    shown = by_number[not_sent.number]
    assert shown["pos"]["status"] == "failed" and shown["pos"]["can_retry"] is True
    assert "pos_retry" in shown["actions"]
    assert [o["pos"] for o in board["orders"] if o["number"] != not_sent.number] == [None]

    with django_capture_on_commit_callbacks(execute=True):
        again = staff_client.post(
            reverse("portal:order-action", args=[not_sent.public_id, "pos_retry"]), format="json"
        )
    assert again.status_code == 200
    assert again.json()["pos"]["status"] == "queued"
    assert "pos_retry" not in again.json()["actions"]
    # Pressing again while it is queued does nothing.
    twice = staff_client.post(
        reverse("portal:order-action", args=[not_sent.public_id, "pos_retry"]), format="json"
    )
    assert twice.status_code == 400


# --- Stock ---------------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_stock_lists_products_and_options_and_toggles_them(staff_client, kallithea):
    freddo = make_freddo(kallithea)
    oat = freddo.option("Oat milk")

    staff_client.post(
        reverse("portal:modifier-availability", args=["kallithea", oat.pk]),
        {"available": False},
        format="json",
    )
    staff_client.post(
        reverse("portal:product-availability", args=["kallithea", freddo.product.pk]),
        {"available": False},
        format="json",
    )
    stock = staff_client.get(reverse("portal:stock", args=["kallithea"])).json()

    product = stock["products"][0]["items"][0]
    assert product["name"] == "Φρέντο Εσπρέσο"
    assert product["out_of_stock"] is True
    assert product["unavailable_until"] == "2026-12-07T21:00:00+02:00"  # until closing
    assert stock["closes_at"] == "2026-12-07T21:00:00+02:00"
    milk = next(section for section in stock["modifiers"] if section["name"] == "Milk")
    assert {i["name"]: i["out_of_stock"] for i in milk["items"]} == {
        "Fresh milk": False,
        "Oat milk": True,
    }

    staff_client.post(
        reverse("portal:product-availability", args=["kallithea", freddo.product.pk]),
        {"available": True},
        format="json",
    )
    stock = staff_client.get(reverse("portal:stock", args=["kallithea"])).json()
    assert stock["products"][0]["items"][0]["out_of_stock"] is False


@time_machine.travel(NOON, tick=False)
def test_stock_can_stay_out_until_reactivated(staff_client, kallithea):
    freddo = make_freddo(kallithea)
    url = reverse("portal:product-availability", args=["kallithea", freddo.product.pk])

    response = staff_client.post(url, {"available": False, "until": "reactivated"}, format="json")

    assert response.status_code == 204
    item = staff_client.get(reverse("portal:stock", args=["kallithea"])).json()["products"][0][
        "items"
    ][0]
    assert item["out_of_stock"] is True
    assert item["unavailable_until"] is None  # no end: until turned back on
    with time_machine.travel(NOON + timedelta(days=2), tick=False):
        later = staff_client.get(reverse("portal:stock", args=["kallithea"])).json()
    assert later["products"][0]["items"][0]["out_of_stock"] is True

    staff_client.post(url, {"available": True}, format="json")
    back = staff_client.get(reverse("portal:stock", args=["kallithea"])).json()
    assert back["products"][0]["items"][0]["out_of_stock"] is False


def test_stock_until_must_be_closing_or_reactivated(staff_client, kallithea):
    freddo = make_freddo(kallithea)
    url = reverse("portal:product-availability", args=["kallithea", freddo.product.pk])

    response = staff_client.post(url, {"available": False, "until": "tomorrow"}, format="json")

    assert response.status_code == 400
