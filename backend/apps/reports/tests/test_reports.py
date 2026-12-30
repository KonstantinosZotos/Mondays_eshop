"""The reports' numbers, worked out from a handful of orders with known amounts."""

from datetime import date, datetime, timedelta
from decimal import Decimal

import pytest
from django.contrib.auth.models import Permission
from django.urls import reverse
from django.utils import translation

from apps.catalog.tests.factories import make_group, make_product
from apps.loyalty.models import (
    LoyaltyAccount,
    PointsTransaction,
    StampCard,
    StampCardProgram,
    StampTransaction,
)
from apps.orders.models import OrderDiscount, OrderItem, OrderItemModifier
from apps.orders.tests.factories import make_order
from apps.reports.filters import FilterForm, Filters, filters_from, period_days
from apps.reports.queries import discounts, hours, overview, per_store, products
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db

DAY = date(2026, 12, 10)  # a Thursday


def at(hour: int, minute: int = 0, day: date = DAY) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=STORE_TIMEZONE)


THE_DAY = Filters(first_day=DAY, last_day=DAY)


@pytest.fixture(autouse=True)
def _english():
    """The reports' texts in English here, so the expected labels read clearly."""
    with translation.override("en"):
        yield


@pytest.fixture
def stores():
    return make_store(slug="kallithea", name_el="Καλλιθέα"), make_store(
        slug="tavros", name_el="Ταύρος"
    )


@pytest.fixture
def freddo():
    return make_product(name_el="Φρέντο", sku="FREDDO")


@pytest.fixture
def brownie():
    return make_product(name_el="Μπράουνι", sku="BROWNIE")


def sale(store, lines, *, discounts=(), status="completed", placed_at=None, **fields):
    """An order with these (product, quantity, line total) lines and discounts (source, amount)."""
    subtotal = sum((Decimal(total) for _, _, total in lines), Decimal("0.00"))
    off = sum((Decimal(d[1]) for d in discounts), Decimal("0.00"))
    delivery = Decimal(fields.pop("delivery_fee", "0.00"))
    placed = placed_at or at(12)
    order = make_order(
        store=store,
        status=status,
        placed_at=placed,
        accepted_at=fields.pop("accepted_at", placed + timedelta(minutes=4))
        if status in ("accepted", "ready", "out_for_delivery", "completed")
        else None,
        subtotal=subtotal,
        discount_total=off,
        delivery_fee=delivery,
        total=subtotal - off + delivery,
        **fields,
    )
    order.items.all().delete()
    for product, quantity, total in lines:
        OrderItem.objects.create(
            order=order,
            product=product,
            product_sku=product.sku,
            product_name=product.name_el,
            unit_price=Decimal(total) / quantity,
            quantity=quantity,
            vat_rate=13,
            line_total=Decimal(total),
        )
    for source, amount, *product in discounts:
        OrderDiscount.objects.create(
            order=order,
            source=source,
            code="SAVE10" if source == "coupon" else "",
            description=source,
            amount=Decimal(amount),
            product=product[0] if product else None,
        )
    return order


def figures(report) -> dict:
    return {label: value for label, value in report.figures}


def rows(report, key: str) -> list[list]:
    return [[getattr(v, "value", v) for v in row] for row in report.table(key).rows]


# --- Periods -----------------------------------------------------------------------------


def test_periods_in_athens_time():
    today = date(2026, 12, 10)  # Thursday
    assert period_days("today", today) == (today, today)
    assert period_days("yesterday", today) == (date(2026, 12, 9), date(2026, 12, 9))
    assert period_days("week", today) == (date(2026, 12, 7), today)  # from Monday
    assert period_days("month", today) == (date(2026, 12, 1), today)
    assert period_days("last_month", today) == (date(2026, 11, 1), date(2026, 11, 30))

    f = Filters(first_day=today, last_day=today)
    assert f.start == datetime(2026, 12, 10, 0, 0, tzinfo=STORE_TIMEZONE)
    assert f.end == datetime(2026, 12, 11, 0, 0, tzinfo=STORE_TIMEZONE)


def test_custom_dates_are_put_in_order_and_bad_input_means_this_month():
    form = FilterForm({"period": "custom", "date_from": "2026-12-09", "date_to": "2026-12-01"})
    assert filters_from(form, today=DAY).first_day == date(2026, 12, 1)
    assert filters_from(form, today=DAY).last_day == date(2026, 12, 9)

    nonsense = FilterForm({"period": "custom", "date_from": "yesterday-ish"})
    assert filters_from(nonsense, today=DAY).first_day == date(2026, 12, 1)


# --- Overview ----------------------------------------------------------------------------


def test_sales_are_the_accepted_orders_and_the_rest_are_lost(stores, freddo):
    kallithea, _ = stores
    sale(kallithea, [(freddo, 2, "6.00")], delivery_fee="1.50")  # 7.50
    sale(kallithea, [(freddo, 1, "3.00")], status="accepted")  # in progress: a sale
    sale(kallithea, [(freddo, 1, "3.00")], status="rejected", rejection_reason="No milk")
    sale(kallithea, [(freddo, 1, "3.00")], status="not_responded")
    sale(kallithea, [(freddo, 1, "3.00")], status="pending")  # not decided: neither
    sale(kallithea, [(freddo, 1, "3.00")], placed_at=at(12, day=DAY + timedelta(days=1)))

    report = overview(THE_DAY)

    f = figures(report)
    assert f["Orders"] == 2
    assert f["Revenue"].value == Decimal("10.50")
    assert f["Delivery fees"].value == Decimal("1.50")
    assert f["Average order"].value == Decimal("5.25")
    assert f["Lost orders"] == 2
    assert rows(report, "reasons") == [["No milk", 1]]


def test_filters_by_store_fulfilment_and_channel(stores, freddo):
    kallithea, tavros = stores
    sale(kallithea, [(freddo, 1, "3.00")], channel="app")
    sale(tavros, [(freddo, 1, "4.00")], fulfilment="pickup")

    assert figures(overview(Filters(DAY, DAY, store=tavros)))["Revenue"].value == Decimal("4.00")
    assert figures(overview(Filters(DAY, DAY, fulfilment="pickup")))["Orders"] == 1
    assert figures(overview(Filters(DAY, DAY, channel="app")))["Revenue"].value == Decimal("3.00")
    channels = rows(overview(THE_DAY), "channel")
    assert channels == [
        ["Website", 1, Decimal("4.00"), Decimal("4") * 100 / Decimal("7")],
        ["Mobile app", 1, Decimal("3.00"), Decimal("3") * 100 / Decimal("7")],
    ]


def test_new_and_returning_customers(stores, freddo, user):
    kallithea, _ = stores
    # Returning: bought before the period (as a guest, email in other capitals).
    sale(
        kallithea,
        [(freddo, 1, "3.00")],
        customer_email="Eleni@Example.com",
        placed_at=at(12, day=DAY - timedelta(days=30)),
    )
    sale(kallithea, [(freddo, 1, "3.00")], customer_email="eleni@example.com")
    sale(kallithea, [(freddo, 1, "3.00")], customer_email="nikos@example.com")  # new guest
    sale(kallithea, [(freddo, 1, "3.00")], user=user)  # new, with an account
    sale(kallithea, [(freddo, 1, "3.00")], user=user, placed_at=at(18))  # same customer again

    customers = {row[0]: row[1] for row in rows(overview(THE_DAY), "customers")}
    assert customers == {
        "New (first order)": 2,
        "Returning": 1,
        "With an account": 1,
        "Guests": 2,
    }


# --- Per store ---------------------------------------------------------------------------


def test_per_store_sales_acceptance_and_time_to_accept(stores, freddo):
    kallithea, tavros = stores
    sale(kallithea, [(freddo, 1, "3.00")], accepted_at=at(12, 2))  # 2 minutes
    sale(kallithea, [(freddo, 1, "5.00")], accepted_at=at(12, 6), channel="app")  # 6 minutes
    sale(kallithea, [(freddo, 1, "3.00")], status="rejected")
    sale(kallithea, [(freddo, 1, "3.00")], status="not_responded")
    sale(tavros, [(freddo, 1, "2.00")], fulfilment="pickup")

    table = per_store(THE_DAY).table("stores")
    kallithea_row = [getattr(v, "value", v) for v in table.rows[0]]
    assert kallithea_row[0] == "Store kallithea"  # the name in the language in use
    assert kallithea_row[1] == 2  # orders (sales)
    assert kallithea_row[4] == Decimal("8.00")  # revenue
    assert kallithea_row[7] == Decimal(50)  # from the app
    assert kallithea_row[8] == Decimal(50)  # accepted 2 of the 4 it decided on
    assert kallithea_row[9:11] == [1, 1]  # rejected, not answered
    assert kallithea_row[11] == Decimal(4)  # minutes to accept, on average
    assert table.total[1] == 3


# --- Products ----------------------------------------------------------------------------


def test_product_discounts_free_items_first_then_shared(stores, freddo, brownie):
    kallithea, _ = stores
    # Freddo 3.00 + Brownie 2.00; the brownie is a stamp reward (2.00 off),
    # and a coupon takes 0.30 off the rest: it can only come off the freddo.
    sale(
        kallithea,
        [(freddo, 1, "3.00"), (brownie, 1, "2.00")],
        discounts=[("stamp_reward", "2.00", brownie), ("coupon", "0.30")],
    )
    # Two freddos with 10% off the order (0.60), plus free delivery: not a product discount.
    sale(
        kallithea,
        [(freddo, 2, "6.00")],
        discounts=[("automatic", "0.60")],
        delivery_fee="1.50",
    )
    order = sale(kallithea, [(freddo, 1, "3.00")])
    OrderDiscount.objects.create(
        order=order,
        source="coupon",
        description="Free delivery",
        amount=Decimal("1.50"),
        applies_to_delivery=True,
    )

    report = products(THE_DAY)
    by_name = {row[0]: row for row in rows(report, "products")}
    # name, quantity, orders, gross, discount, net, average discount, share
    assert by_name["Φρέντο"][1:6] == [4, 3, Decimal("12.00"), Decimal("0.90"), Decimal("11.10")]
    assert by_name["Μπράουνι"][1:6] == [1, 1, Decimal("2.00"), Decimal("2.00"), Decimal("0.00")]
    assert by_name["Μπράουνι"][6] == Decimal(100)
    assert report.table("products").total[4].value == Decimal("2.90")


def test_most_chosen_options_count_quantities(stores, freddo):
    kallithea, _ = stores
    order = sale(kallithea, [(freddo, 3, "9.00")])
    item = order.items.get()
    oat = make_group("Milk", options=[("Oat", "0.40")]).modifiers.get()
    OrderItemModifier.objects.create(
        order_item=item,
        modifier=oat,
        group_name="Γάλα",
        modifier_name="Βρώμης",
        price=Decimal("0.40"),
    )

    assert rows(products(THE_DAY), "options") == [["Γάλα", "Βρώμης", 3]]


# --- Discounts and loyalty ---------------------------------------------------------------


def test_discounts_stamps_points_and_coupons(stores, freddo, brownie, user):
    kallithea, _ = stores
    program = StampCardProgram.objects.create(
        name_el="Κάρτα καφέ", is_active=True, stamps_required=8
    )
    program.reward_products.add(brownie)
    card = StampCard.objects.create(program=program, user=user, stamps_balance=2)
    account = LoyaltyAccount.objects.create(user=user, member_code="M1", points_balance=120)

    rewarded = sale(
        kallithea,
        [(freddo, 1, "3.00"), (brownie, 1, "2.00")],
        discounts=[("stamp_reward", "2.00", brownie), ("coupon", "0.30")],
        user=user,
    )
    StampTransaction.objects.create(card=card, kind="redeem", stamps=-8, order=rewarded)
    StampTransaction.objects.create(card=card, kind="earn", stamps=1, order=rewarded)
    with_points = sale(kallithea, [(freddo, 2, "6.00")], discounts=[("points", "1.00")], user=user)
    PointsTransaction.objects.create(account=account, kind="redeem", points=-100, order=with_points)
    PointsTransaction.objects.create(account=account, kind="earn", points=5, order=with_points)
    sale(kallithea, [(freddo, 1, "3.00")])  # no discount
    rejected = sale(
        kallithea, [(freddo, 1, "3.00")], status="rejected", discounts=[("coupon", "0.30")]
    )
    StampTransaction.objects.create(card=card, kind="earn", stamps=1, order=rejected)  # not counted

    report = discounts(THE_DAY)

    f = figures(report)
    assert f["Discounts"].value == Decimal("3.30")
    assert f["Orders with a discount"].value == Decimal(2) * 100 / Decimal(3)
    assert f["Average discount per order"].value == Decimal("1.10")
    assert f["Average discount per discounted order"].value == Decimal("1.65")
    assert rows(report, "stamps") == [["Κάρτα καφέ", 1, 1, 8, Decimal("2.00")]]
    points = {row[0]: row[1] for row in rows(report, "points")}
    assert points["Points earned"] == 5
    assert points["Points used"] == 100
    assert points["Discount from points"] == Decimal("1.00")
    assert points["Points customers hold now (all stores)"] == 120
    assert rows(report, "coupons") == [["SAVE10", 1, Decimal("0.30")]]


# --- Hours -------------------------------------------------------------------------------


def test_orders_per_hour_and_weekday_in_athens_time(stores, freddo):
    kallithea, _ = stores
    sale(kallithea, [(freddo, 1, "3.00")], placed_at=at(9, 15))
    sale(kallithea, [(freddo, 1, "3.00")], placed_at=at(9, 50))
    sale(kallithea, [(freddo, 1, "4.00")], placed_at=at(11, 5))

    report = hours(THE_DAY)
    assert [row[:2] for row in rows(report, "hours")] == [
        ["09:00–10:00", 2],
        ["10:00–11:00", 0],
        ["11:00–12:00", 1],
    ]
    weekdays = rows(report, "weekdays")
    assert weekdays[3][:3] == ["Thursday", 3, Decimal("10.00")]
    assert sum(row[1] for row in weekdays) == 3


# --- The admin pages ---------------------------------------------------------------------


def test_report_pages_open_for_superusers(admin_client, stores, freddo):
    sale(stores[0], [(freddo, 1, "3.00")])
    for name in ("overview", "stores", "products", "discounts", "hours"):
        url = reverse("admin:reports_report_show", args=[name])
        response = admin_client.get(
            url, {"period": "custom", "date_from": "2026-12-10", "date_to": "2026-12-10"}
        )
        assert response.status_code == 200, name
    assert admin_client.get(reverse("admin:reports_report_changelist")).status_code == 302


def test_csv_download_opens_in_greek_excel(admin_client, stores, freddo):
    sale(stores[0], [(freddo, 1, "1234.50")])
    response = admin_client.get(
        reverse("admin:reports_report_show", args=["overview"]),
        {"period": "custom", "date_from": "2026-12-10", "date_to": "2026-12-10", "csv": "days"},
    )
    text = response.content.decode("utf-8")
    assert (
        response["Content-Disposition"]
        == 'attachment; filename="overview-days-2026-12-10-2026-12-10.csv"'
    )
    assert text.startswith("﻿")  # so Excel reads Greek correctly
    assert ";1;1234,50;1234,50" in text  # semicolons, decimal comma, no € sign


def test_only_staff_with_the_permission_see_reports(client, django_user_model):
    staff = django_user_model.objects.create_user(
        email="staff@mondayscafe.gr", password="x", is_staff=True
    )
    client.force_login(staff)
    url = reverse("admin:reports_report_show", args=["overview"])
    assert client.get(url).status_code == 403

    staff.user_permissions.add(Permission.objects.get(codename="view_reports"))
    staff = django_user_model.objects.get(pk=staff.pk)  # fresh permission cache
    client.force_login(staff)
    assert client.get(url).status_code == 200


def test_stamps_redeemed_per_store_and_the_coffee_owed(stores, freddo, user):
    kallithea, tavros = stores
    program = StampCardProgram.objects.create(name_el="Κάρτα", is_active=True, stamps_required=8)
    card = StampCard.objects.create(program=program, user=user)

    def reward(store, value, *, status="completed"):
        order = sale(
            store, [(freddo, 1, value)], discounts=[("stamp_reward", value, freddo)], status=status
        )
        StampTransaction.objects.create(card=card, kind="redeem", stamps=-8, order=order)

    for _ in range(53):  # 53 rewards: 1 kg (for 50 rewards), 3 left over
        reward(kallithea, "3.00")
    reward(kallithea, "3.00", status="rejected")  # given back: doesn't count
    reward(tavros, "2.08")  # a freddo espresso
    reward(tavros, "2.25")  # a cappuccino, another day: 2 rewards, no kilo yet

    table = discounts(THE_DAY).table("stamps_stores")
    by_store = {row[0]: row[1:] for row in rows_of(table)}
    # rewards, stamps, value, average value per reward, carried over, kg, left over
    assert by_store["Store kallithea"] == [53, 424, Decimal("159.00"), Decimal("3.00"), 0, 1, 3]
    assert by_store["Store tavros"] == [2, 16, Decimal("4.33"), Decimal("2.165"), 0, 0, 2]
    with translation.override("el"):
        assert table.rows[1][4].show() == "2,17 €"  # rounded to the cent, as admin shows it
    assert table.total[1] == 55
    assert table.total[4].value == Decimal("163.33") / 55  # the average over every reward
    assert table.total[6] == 1


def test_rewards_that_didnt_make_a_kilo_carry_over_to_the_next_period(stores, freddo, user):
    kallithea, tavros = stores
    program = StampCardProgram.objects.create(name_el="Κάρτα", is_active=True, stamps_required=5)
    card = StampCard.objects.create(program=program, user=user)

    def reward(store, day):
        order = sale(
            store,
            [(freddo, 1, "2.00")],
            discounts=[("stamp_reward", "2.00", freddo)],
            placed_at=at(12, day=day),
        )
        StampTransaction.objects.create(card=card, kind="redeem", stamps=-5, order=order)

    last_month = DAY - timedelta(days=30)
    for _ in range(70):  # 70 rewards before the period: 1 kg given then, 20 carried over
        reward(kallithea, last_month)
    for _ in range(35):  # 35 rewards in the period: 20 + 35 = 55 -> 1 kg, 5 left over
        reward(kallithea, DAY)
    for _ in range(30):  # 30 rewards before, none in the period: still shown, nothing owed
        reward(tavros, last_month)

    by_store = {row[0]: row[1:] for row in rows_of(discounts(THE_DAY).table("stamps_stores"))}

    # rewards, stamps, value, average value per reward, carried over, kg, left over
    assert by_store["Store kallithea"] == [35, 175, Decimal("70.00"), Decimal("2.00"), 20, 1, 5]
    assert by_store["Store tavros"] == [0, 0, Decimal("0"), Decimal("0"), 30, 0, 30]


def rows_of(table) -> list[list]:
    return [[getattr(v, "value", v) for v in row] for row in table.rows]
