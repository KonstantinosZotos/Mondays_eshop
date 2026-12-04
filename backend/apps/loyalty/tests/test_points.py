"""Points through an order's life: shown at checkout, used, earned, given back, expired."""

from datetime import datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
import time_machine
from django.urls import reverse
from django.utils import timezone

from apps.catalog.tests.factories import make_freddo
from apps.loyalty.models import LoyaltyAccount, PointsProgram, PointsTransaction
from apps.loyalty.services import (
    PointsError,
    account_for,
    points_adjust,
    points_expire_inactive,
    points_redeem,
)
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


@pytest.fixture(autouse=True)
def program():
    # The migration's program, switched on: 1 point/€, 1 point = €0.05, min 100,
    # up to 50%, welcome bonus 50, expiry after 12 months.
    PointsProgram.objects.update(is_active=True)
    return PointsProgram.objects.get()


@pytest.fixture
def freddo():
    store = make_store(delivery_fee="1.50", min_order_for_delivery="5.00")
    make_zone(store)
    return make_freddo(store)


@pytest.fixture
def staff(django_user_model):
    return django_user_model.objects.create_user(email="staff@mondayscafe.gr", password="x")


def give(user, points: int) -> LoyaltyAccount:
    account = account_for(user)
    PointsTransaction.objects.create(account=account, kind="adjust", points=points)
    account.points_balance = points
    account.last_activity_at = timezone.now()
    account.save()
    return account


def place(client, freddo, quantity=3, **extra) -> dict:
    data = checkout(
        freddo,
        customer={"name": "Maria", "phone": "6912345678"},
        lines=[line(freddo, "Medium", "Oat milk", quantity=quantity)],  # 3.40 each
        idempotency_key=str(uuid4()),
        **extra,
    )
    response = client.post(PLACE, data, format="json", HTTP_ACCEPT_LANGUAGE="en")
    assert response.status_code == 201, response.json()
    return response.json()


def complete(order_id, staff, callbacks):
    order = Order.objects.get(public_id=order_id)
    with callbacks(execute=True):
        workflow.order_accept(order=order, actor=staff, minutes=10)
        workflow.order_mark_out_for_delivery(order=order, actor=staff)
        workflow.order_complete(order=order, actor=staff)


# --- Earning -----------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_a_completed_order_earns_points_and_the_welcome_bonus(
    auth_client, user, freddo, staff, django_capture_on_commit_callbacks
):
    order = place(auth_client, freddo)  # items 10.20, delivery 1.50 (no points on it)
    assert account_for(user).points_balance == 0  # nothing until completed

    complete(order["public_id"], staff, django_capture_on_commit_callbacks)

    account = account_for(user)
    assert account.points_balance == 10 + 50
    assert list(account.transactions.values_list("kind", "points")) == [
        ("welcome", 50),
        ("earn", 10),
    ]
    page = auth_client.get(reverse("orders:detail", args=[order["public_id"]])).json()
    assert page["points_earned"] == 60

    second = place(auth_client, freddo)
    complete(second["public_id"], staff, django_capture_on_commit_callbacks)
    assert account_for(user).points_balance == 70  # no second welcome bonus


@time_machine.travel(NOON, tick=False)
def test_guests_and_inactive_programs_earn_nothing(
    api_client, auth_client, user, freddo, staff, program, django_capture_on_commit_callbacks
):
    guest = api_client.post(PLACE, checkout(freddo), format="json").json()
    complete(guest["public_id"], staff, django_capture_on_commit_callbacks)
    program.is_active = False
    program.save()
    mine = place(auth_client, freddo)
    complete(mine["public_id"], staff, django_capture_on_commit_callbacks)

    assert not PointsTransaction.objects.exists()


@time_machine.travel(NOON, tick=False)
def test_points_are_earned_after_item_discounts_but_not_free_delivery(
    auth_client, user, freddo, staff, program, django_capture_on_commit_callbacks
):
    program.welcome_bonus_points = 0
    program.save()
    make_coupon("TWO", discount_type="fixed_amount", value=Decimal("2.00"))
    make_coupon("FREEDEL", discount_type="free_delivery", value=0)

    first = place(auth_client, freddo, coupon_code="TWO")  # 10.20 - 2.00 = 8.20
    second = place(auth_client, freddo, coupon_code="FREEDEL")  # 10.20
    for order in (first, second):
        complete(order["public_id"], staff, django_capture_on_commit_callbacks)

    assert list(account_for(user).transactions.values_list("points", flat=True)) == [10, 8]


@time_machine.travel(NOON, tick=False)
def test_auto_completed_orders_earn_too(
    auth_client, user, freddo, staff, django_capture_on_commit_callbacks
):
    order = Order.objects.get(public_id=place(auth_client, freddo)["public_id"])
    workflow.order_accept(order=order, actor=staff, minutes=10)

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_complete_if_overdue(order_id=order.id, now=NOON + timedelta(hours=2))

    assert account_for(user).points_balance == 60


@time_machine.travel(NOON, tick=False)
def test_points_per_coffee(
    auth_client, user, freddo, staff, program, django_capture_on_commit_callbacks
):
    program.points_per_euro = 0
    program.welcome_bonus_points = 0
    program.save()
    rule = program.item_rules.create(
        name_el="Κάθε καφές", name_en="Every coffee", points_per_item=10
    )
    rule.categories.add(freddo.product.category)

    assert quote(auth_client, freddo, quantity=3)["points"]["will_earn"] == 30
    order = place(auth_client, freddo, quantity=3)
    complete(order["public_id"], staff, django_capture_on_commit_callbacks)

    assert account_for(user).points_balance == 30
    rules = auth_client.get(reverse("loyalty:me")).json()["program"]["item_rules"]
    assert rules == [{"name": "Κάθε καφές", "points_per_item": 10}]


@time_machine.travel(NOON, tick=False)
def test_ten_points_per_coffee_and_70_points_for_two_euros(
    auth_client, user, freddo, staff, program, django_capture_on_commit_callbacks
):
    """The scheme HQ described: 10 points for every coffee, every 70 points = €2.00."""
    program.points_per_euro = 0
    program.welcome_bonus_points = 0
    program.reward_points, program.reward_value = 70, Decimal("2.00")
    program.min_points_to_redeem, program.max_redeem_percent = 70, 100
    program.save()
    program.item_rules.create(name_el="Κάθε καφές", points_per_item=10).categories.add(
        freddo.product.category
    )

    # 15 coffees over two orders: 150 points
    for quantity in (7, 8):
        order = place(auth_client, freddo, quantity=quantity)
        complete(order["public_id"], staff, django_capture_on_commit_callbacks)
    assert account_for(user).points_balance == 150

    # Next order: two full steps (140 points) = €4.00 off; 10 points stay
    body = quote(auth_client, freddo, quantity=3, use_points=True)  # 10.20, delivery min 5
    assert [(d["description"], d["amount"]) for d in body["discounts"]] == [("140 points", "4.00")]
    place(auth_client, freddo, quantity=3, use_points=True)
    assert account_for(user).points_balance == 10


def test_admin_rule_needs_products_or_categories(admin_client, program, freddo):
    url = reverse("admin:loyalty_pointsprogram_change", args=[program.pk])
    form = {
        "name": program.name,
        "is_active": "on",
        "points_per_euro": "1.00",
        "points_per_order": "0",
        "welcome_bonus_points": "50",
        "reward_points": "100",
        "reward_value": "5.00",
        "redeem_in_steps": "on",
        "min_points_to_redeem": "100",
        "max_redeem_percent": "50",
        "expire_after_inactive_months": "12",
        "item_rules-TOTAL_FORMS": "1",
        "item_rules-INITIAL_FORMS": "0",
        "item_rules-0-name_el": "Κάθε καφές",
        "item_rules-0-points_per_item": "10",
    }

    without = admin_client.post(url, form)
    with_category = admin_client.post(
        url, {**form, "item_rules-0-categories": [freddo.product.category_id]}
    )

    assert without.status_code == 200  # the form again, with the error
    assert "Επιλέξτε τα προϊόντα ή τις κατηγορίες" in without.content.decode()
    assert with_category.status_code == 302
    assert program.item_rules.get().categories.get() == freddo.product.category


def test_admin_accepts_zero_to_only_collect_points(admin_client, program):
    url = reverse("admin:loyalty_pointsprogram_change", args=[program.pk])
    form = {
        "name": program.name,
        "points_per_euro": "1.00",
        "points_per_order": "0",
        "welcome_bonus_points": "50",
        "reward_points": "70",
        "reward_value": "0",  # collect only
        "min_points_to_redeem": "70",
        "max_redeem_percent": "0",
        "expire_after_inactive_months": "12",
        "item_rules-TOTAL_FORMS": "0",
        "item_rules-INITIAL_FORMS": "0",
    }

    assert admin_client.post(url, form).status_code == 302
    program.refresh_from_db()
    assert not program.can_redeem


# --- At checkout ----------------------------------------------------------------------


def quote(client, freddo, quantity=3, **extra) -> dict:
    body = {
        "store": freddo.store.slug,
        "fulfilment": "delivery",
        "lines": [line(freddo, "Medium", "Oat milk", quantity=quantity)],
        **extra,
    }
    return client.post(QUOTE, body, format="json", HTTP_ACCEPT_LANGUAGE="en").json()


@time_machine.travel(NOON, tick=False)
def test_the_quote_shows_points_to_earn_and_to_use(auth_client, user, freddo):
    give(user, 240)

    points = quote(auth_client, freddo, quantity=6)["points"]  # items 20.40

    assert points == {
        "balance": 240,
        "balance_value": "10.00",  # what can be spent now: 2 full steps of 100
        "min_points_to_redeem": 100,
        "redeem_from_amount": "10.00",
        "redeemable_points": 200,  # 50% of 20.40 = 10.20: 2 full steps of 100 (€5.00)
        "redeemable_amount": "10.00",
        "using": False,
        "will_earn": 20,
        "welcome_bonus": 50,
    }


@time_machine.travel(NOON, tick=False)
def test_guests_see_what_they_could_earn(api_client, freddo, program):
    points = quote(api_client, freddo)["points"]
    assert (points["balance"], points["will_earn"], points["redeemable_points"]) == (None, 10, 0)

    program.is_active = False
    program.save()
    assert quote(api_client, freddo)["points"] is None


@time_machine.travel(NOON, tick=False)
def test_paying_with_points(
    auth_client, user, freddo, staff, program, django_capture_on_commit_callbacks
):
    program.welcome_bonus_points = 0
    program.save()
    give(user, 240)

    body = quote(auth_client, freddo, quantity=6, use_points=True)
    assert body["discounts"] == [
        {"source": "points", "code": "", "description": "200 points", "amount": "10.00"}
    ]
    assert (body["total"], body["points"]["will_earn"]) == ("11.90", 10)  # earns on 10.40 paid

    order = place(auth_client, freddo, quantity=6, use_points=True)
    assert order["total"] == "11.90"
    assert order["discounts"][0]["description"] == "200 πόντοι"  # Greek, for the store
    assert account_for(user).points_balance == 40

    complete(order["public_id"], staff, django_capture_on_commit_callbacks)
    assert account_for(user).points_balance == 50


@time_machine.travel(NOON, tick=False)
def test_a_failed_order_gives_the_points_back(
    auth_client, user, freddo, django_capture_on_commit_callbacks
):
    give(user, 240)
    order = Order.objects.get(
        public_id=place(auth_client, freddo, quantity=6, use_points=True)["public_id"]
    )

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_cancel_by_customer(order=order)

    account = account_for(user)
    assert account.points_balance == 240
    assert list(account.transactions.values_list("kind", "points"))[:2] == [
        ("reverse", 200),
        ("redeem", -200),
    ]


@time_machine.travel(NOON, tick=False)
def test_a_coupon_that_does_not_combine_gives_way_to_points(auth_client, user, freddo):
    give(user, 240)
    make_coupon("SOLO", combinable_with_loyalty=False)
    make_coupon("FRIENDLY", combinable_with_loyalty=True)

    solo = quote(auth_client, freddo, quantity=6, coupon_code="SOLO", use_points=True)
    friendly = quote(auth_client, freddo, quantity=6, coupon_code="FRIENDLY", use_points=True)

    assert solo["coupon_error"]["code"] == "not_combinable"
    assert [d["source"] for d in solo["discounts"]] == ["points"]
    # 10% of 20.40 = 2.04; points then pay up to 50% of the remaining 18.36 (9.18):
    # one full step of 100 points = 5.00
    assert [(d["source"], d["amount"]) for d in friendly["discounts"]] == [
        ("coupon", "2.04"),
        ("points", "5.00"),
    ]


def test_points_cannot_go_below_zero(user):
    order = Order(pk=None)
    with pytest.raises(PointsError):
        points_redeem(user=user, order=order, points=10)


# --- Expiry, corrections, the account page ---------------------------------------------------


def test_balances_expire_after_months_without_orders(user, django_user_model, program):
    active_user = django_user_model.objects.create_user(email="active@example.com", password="x")
    sleeping = give(user, 120)
    sleeping.last_activity_at = timezone.now() - timedelta(days=370)
    sleeping.save()
    give(active_user, 80)

    assert points_expire_inactive() == 1
    assert account_for(user).points_balance == 0
    assert account_for(active_user).points_balance == 80

    program.expire_after_inactive_months = None  # never
    program.save()
    assert points_expire_inactive() == 0


def test_hq_corrects_a_balance_in_admin(admin_client, admin_user, user):
    account = give(user, 20)

    response = admin_client.post(
        reverse("admin:loyalty_pointstransaction_add"),
        {"account": account.pk, "points": "50", "note": "Sorry for the cold coffee"},
    )

    assert response.status_code == 302
    row = account.transactions.get(kind="adjust", points=50)
    assert (row.created_by, row.note) == (admin_user, "Sorry for the cold coffee")
    assert account_for(user).points_balance == 70


def test_admin_pages_open(admin_client, user):
    give(user, 10)
    for name in ["pointsprogram", "loyaltyaccount", "pointstransaction"]:
        assert admin_client.get(reverse(f"admin:loyalty_{name}_changelist")).status_code == 200


def test_my_points_history_comes_10_per_page(auth_client, user, program):
    account = give(user, 0)
    for number in range(12):
        points_adjust(account=account, points=1, note=f"#{number}", by=user)

    body = auth_client.get(reverse("loyalty:me")).json()
    first = auth_client.get(reverse("loyalty:history")).json()
    second = auth_client.get(reverse("loyalty:history"), {"page": 2}).json()

    assert [row["note"] for row in body["history"]] == ["#11", "#10", "#9"]  # latest 3
    assert (body["history_count"], first["count"]) == (13, 13)
    assert (len(first["results"]), len(second["results"])) == (10, 3)


def test_my_points(auth_client, user, program):
    give(user, 240)
    points_adjust(account=account_for(user), points=10, note="Bonus", by=user)

    body = auth_client.get(reverse("loyalty:me")).json()

    assert (body["balance"], body["balance_value"]) == (250, "10.00")  # 2 full steps
    assert body["points_to_next_reward"] == 50
    assert body["history_count"] == 2
    assert body["program"]["min_points_to_redeem"] == 100
    assert len(body["member_code"]) == 14  # "K7QM-3XPA-9TRD"
    assert [row["kind"] for row in body["history"]] == ["adjust", "adjust"]
    assert body["expires_on"] is not None

    program.is_active = False
    program.save()
    assert auth_client.get(reverse("loyalty:me")).json()["program"] is None
