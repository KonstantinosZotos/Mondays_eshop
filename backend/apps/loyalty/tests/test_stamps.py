"""Stamp cards through an order's life: collected, shown, used, given back, expired."""

from datetime import datetime, timedelta
from uuid import uuid4

import pytest
import time_machine
from django.urls import reverse
from django.utils import timezone

from apps.catalog.tests.factories import make_freddo, make_product
from apps.loyalty.models import StampCard, StampCardProgram, StampTransaction
from apps.loyalty.stamp_services import card_for, stamps_expire_inactive
from apps.orders import workflow
from apps.orders.models import Order
from apps.orders.tests.test_place_order import checkout, line
from apps.promotions.tests.factories import make_coupon
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.tests.factories import make_store, make_zone

pytestmark = pytest.mark.django_db

NOON = datetime(2026, 12, 7, 12, 0, tzinfo=STORE_TIMEZONE)
QUOTE = reverse("orders:quote")
PLACE = reverse("orders:create")


@pytest.fixture
def freddo():
    store = make_store(delivery_fee="1.50", min_order_for_delivery="5.00")
    make_zone(store)
    return make_freddo(store)


@pytest.fixture
def card(freddo):
    """A coffee card: 3 stamps for a free coffee (small, to keep tests short)."""
    program = StampCardProgram.objects.create(
        name_el="Κάρτα καφέ", name_en="Coffee card", is_active=True, stamps_required=3
    )
    program.earn_categories.add(freddo.product.category)
    program.reward_categories.add(freddo.product.category)
    return program


@pytest.fixture
def staff(django_user_model):
    return django_user_model.objects.create_user(email="staff@mondayscafe.gr", password="x")


def stamps(user, program) -> int:
    found = StampCard.objects.filter(user=user, program=program).first()
    return found.stamps_balance if found else 0


def give(user, program, count: int) -> StampCard:
    found = card_for(user, program)
    StampTransaction.objects.create(card=found, kind="adjust", stamps=count)
    found.stamps_balance = count
    found.last_activity_at = timezone.now()
    found.save()
    return found


def lines(freddo, plain=0, oat=0):
    """`plain` Freddos at 3.00 and `oat` Freddos with oat milk at 3.40."""
    result = []
    if plain:
        result.append(line(freddo, "Medium", quantity=plain))
    if oat:
        result.append(line(freddo, "Medium", "Oat milk", quantity=oat))
    return result


def quote(client, freddo, items, **extra) -> dict:
    body = {"store": freddo.store.slug, "fulfilment": "delivery", "lines": items, **extra}
    return client.post(QUOTE, body, format="json", HTTP_ACCEPT_LANGUAGE="en").json()


def place(client, freddo, items, **extra) -> dict:
    data = checkout(
        freddo,
        customer={"name": "Maria", "phone": "6912345678"},
        lines=items,
        idempotency_key=str(uuid4()),
        **extra,
    )
    response = client.post(PLACE, data, format="json", HTTP_ACCEPT_LANGUAGE="en")
    assert response.status_code == 201, response.json()
    return response.json()


def complete(public_id, staff, callbacks):
    order = Order.objects.get(public_id=public_id)
    with callbacks(execute=True):
        workflow.order_accept(order=order, actor=staff, minutes=10)
        workflow.order_mark_out_for_delivery(order=order, actor=staff)
        workflow.order_complete(order=order, actor=staff)


# --- Collecting ------------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_completed_orders_collect_stamps(
    auth_client, user, freddo, card, staff, django_capture_on_commit_callbacks
):
    order = place(auth_client, freddo, lines(freddo, plain=2))
    assert stamps(user, card) == 0  # not until completed

    complete(order["public_id"], staff, django_capture_on_commit_callbacks)

    assert stamps(user, card) == 2
    page = auth_client.get(reverse("orders:detail", args=[order["public_id"]])).json()
    assert page["stamps_earned"] == 2


@time_machine.travel(NOON, tick=False)
def test_guests_inactive_and_ended_cards_collect_nothing(
    api_client, auth_client, user, freddo, card, staff, django_capture_on_commit_callbacks
):
    guest = api_client.post(
        PLACE, checkout(freddo, lines=lines(freddo, plain=3)), format="json"
    ).json()
    complete(guest["public_id"], staff, django_capture_on_commit_callbacks)
    card.valid_until = NOON - timedelta(days=1)
    card.save()
    mine = place(auth_client, freddo, lines(freddo, plain=3))
    complete(mine["public_id"], staff, django_capture_on_commit_callbacks)

    assert not StampTransaction.objects.exists()


# --- The reward at checkout -------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_a_full_card_makes_the_cheapest_coffee_free_automatically(auth_client, user, freddo, card):
    give(user, card, 3)

    body = quote(auth_client, freddo, lines(freddo, plain=1, oat=2))  # 3.00 + 2 × 3.40

    assert body["discounts"] == [
        {
            "source": "stamp_reward",
            "code": "",
            "description": "Coffee card: Freddo Espresso",
            "amount": "3.00",
        }
    ]
    (info,) = body["stamp_cards"]
    assert (info["stamps"], info["reward"], info["reward_amount"]) == (3, "applied", "3.00")
    assert info["will_earn"] == 2  # the free coffee earns no stamp


@time_machine.travel(NOON, tick=False)
def test_the_customer_can_keep_the_reward_for_later(auth_client, user, freddo, card):
    give(user, card, 3)

    body = quote(auth_client, freddo, lines(freddo, plain=2), save_stamp_cards=[card.pk])

    assert body["discounts"] == []
    assert (body["stamp_cards"][0]["reward"], body["stamp_cards"][0]["will_earn"]) == ("saved", 2)


@time_machine.travel(NOON, tick=False)
def test_a_full_card_without_a_reward_item_in_the_cart(auth_client, user, freddo, card):
    give(user, card, 3)
    card.reward_categories.clear()
    card.reward_products.add(make_product())  # e.g. only brownies can be free

    info = quote(auth_client, freddo, lines(freddo, plain=2))["stamp_cards"][0]

    assert info["reward"] == "no_item"


@time_machine.travel(NOON, tick=False)
def test_a_coupon_that_does_not_combine_keeps_the_reward_for_later(auth_client, user, freddo, card):
    give(user, card, 3)
    make_coupon("SOLO", combinable_with_loyalty=False)
    make_coupon("FRIENDLY", combinable_with_loyalty=True)

    solo = quote(auth_client, freddo, lines(freddo, plain=3), coupon_code="SOLO")
    friendly = quote(auth_client, freddo, lines(freddo, plain=3), coupon_code="FRIENDLY")

    assert [d["source"] for d in solo["discounts"]] == ["coupon"]
    assert solo["stamp_cards"][0]["reward"] == "blocked"
    assert [d["source"] for d in friendly["discounts"]] == ["coupon", "stamp_reward"]


@time_machine.travel(NOON, tick=False)
def test_guests_see_the_stamps_they_could_collect(api_client, freddo, card):
    info = quote(api_client, freddo, lines(freddo, plain=2))["stamp_cards"][0]
    assert (info["stamps"], info["will_earn"], info["reward"]) == (None, 2, "none")


# --- Placing and after -------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_using_the_reward(
    auth_client, user, freddo, card, staff, django_capture_on_commit_callbacks
):
    give(user, card, 4)  # one stamp more than needed: it carries over

    order = place(auth_client, freddo, lines(freddo, plain=3))
    assert order["total"] == "7.50"  # 9.00 - 3.00 + 1.50 delivery
    assert order["discounts"][0]["description"] == "Κάρτα καφέ: Φρέντο Εσπρέσο"  # Greek
    assert stamps(user, card) == 1

    complete(order["public_id"], staff, django_capture_on_commit_callbacks)
    assert stamps(user, card) == 3  # 1 + 2 paid coffees: full again


@time_machine.travel(NOON, tick=False)
def test_a_failed_order_gives_the_reward_back(
    auth_client, user, freddo, card, django_capture_on_commit_callbacks
):
    give(user, card, 3)
    order = Order.objects.get(
        public_id=place(auth_client, freddo, lines(freddo, plain=3))["public_id"]
    )

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_cancel_by_customer(order=order)

    assert stamps(user, card) == 3


@time_machine.travel(NOON, tick=False)
def test_a_coffee_free_from_a_coupon_earns_no_stamp(
    auth_client, user, freddo, card, staff, django_capture_on_commit_callbacks
):
    make_coupon("FREECOFFEE", discount_type="free_product", value=0).categories.add(
        freddo.product.category
    )
    body = quote(auth_client, freddo, lines(freddo, plain=3), coupon_code="FREECOFFEE")
    assert body["stamp_cards"][0]["will_earn"] == 2

    order = place(auth_client, freddo, lines(freddo, plain=3), coupon_code="FREECOFFEE")
    complete(order["public_id"], staff, django_capture_on_commit_callbacks)
    assert stamps(user, card) == 2


def test_stamps_expire_after_months_without_a_stamp(user, django_user_model, card):
    other = django_user_model.objects.create_user(email="other@example.com", password="x")
    sleeping = give(user, card, 2)
    sleeping.last_activity_at = timezone.now() - timedelta(days=370)
    sleeping.save()
    give(other, card, 2)

    assert stamps_expire_inactive() == 1
    assert (stamps(user, card), stamps(other, card)) == (0, 2)


def test_my_stamp_cards(auth_client, user, card, freddo):
    give(user, card, 2)

    (mine,) = auth_client.get(reverse("loyalty:me")).json()["stamp_cards"]

    assert (mine["name"], mine["stamps"], mine["stamps_required"]) == ("Κάρτα καφέ", 2, 3)
    assert mine["rewards"] == [freddo.product.category.name]
    assert mine["expires_on"] is not None


def test_hq_corrects_a_card(admin_client, admin_user, user, card):
    found = give(user, card, 1)

    admin_client.post(
        reverse("admin:loyalty_stamptransaction_add"),
        {"card": found.pk, "stamps": "2", "note": "Lost paper card"},
    )

    assert stamps(user, card) == 3
    assert found.transactions.get(kind="adjust", stamps=2).created_by == admin_user


def test_admin_card_needs_what_earns_and_what_is_free(admin_client):
    url = reverse("admin:loyalty_stampcardprogram_add")
    response = admin_client.post(
        url,
        {
            "name_el": "Κάρτα",
            "stamps_required": "9",
            "stamps_per_item": "1",
            "expire_after_inactive_months": "12",
        },
    )
    assert response.status_code == 200
    assert (
        "Επιλέξτε τα προϊόντα ή τις κατηγορίες που κερδίζουν σφραγίδες" in response.content.decode()
    )
    for name in ["stampcardprogram", "stampcard", "stamptransaction"]:
        assert admin_client.get(reverse(f"admin:loyalty_{name}_changelist")).status_code == 200
