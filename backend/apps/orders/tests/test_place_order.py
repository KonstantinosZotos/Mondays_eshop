"""POST /api/v1/orders/: placing an order."""

from datetime import datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
import time_machine
from allauth.account.models import EmailAddress
from django.urls import reverse

from apps.accounts.models import Address
from apps.catalog import services as catalog_services
from apps.catalog.tests.factories import make_freddo
from apps.orders.models import Order, OrderEvent, OrderItemModifier, OrderStatus
from apps.orders.signals import order_placed
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.tests.factories import PIRAEUS_PORT, SYNTAGMA, make_store, make_zone

pytestmark = pytest.mark.django_db

NOON = datetime(2026, 12, 7, 12, 0, tzinfo=STORE_TIMEZONE)
URL = reverse("orders:create")


@pytest.fixture
def freddo():
    store = make_store(delivery_fee="1.50", min_order_for_delivery="5.00")
    make_zone(store)  # 2 km around Syntagma
    return make_freddo(store)


def line(freddo, *names, quantity=1, syrup_flavour=None):
    choices = [{"modifier_id": freddo.option(name).pk} for name in names]
    if syrup_flavour:
        choices.append(
            {
                "modifier_id": freddo.option("Syrup").pk,
                "children": [{"modifier_id": freddo.option(syrup_flavour).pk}],
            }
        )
    return {"product_id": freddo.product.pk, "quantity": quantity, "choices": choices}


def checkout(freddo, **overrides):
    data = {
        "idempotency_key": str(uuid4()),
        "store": freddo.store.slug,
        "fulfilment": "delivery",
        "payment_method": "cash",
        "customer": {"name": "Maria P", "email": "maria@example.com", "phone": "6912345678"},
        "delivery_address": {
            "street": "Ermou",
            "street_number": "10",
            "floor": "2",
            "doorbell_name": "Papadopoulou",
            "city": "Athina",
            "postal_code": "10563",
            "latitude": SYNTAGMA[0],
            "longitude": SYNTAGMA[1],
        },
        "notes": "Please ring twice",
        "lines": [line(freddo, "Medium", "Oat milk", quantity=2)],
    }
    return {**data, **overrides}


@time_machine.travel(NOON, tick=False)
def test_places_a_delivery_order_with_snapshots(
    api_client, freddo, django_capture_on_commit_callbacks
):
    data = checkout(
        freddo,
        lines=[
            line(freddo, "Medium", "Oat milk", quantity=2),
            line(freddo, "Sweet", syrup_flavour="Caramel"),
        ],
    )

    with django_capture_on_commit_callbacks(execute=True):
        response = api_client.post(URL, data, format="json", HTTP_ACCEPT_LANGUAGE="en")

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "pending"
    assert body["number"].isdigit()  # from a database sequence (see the next tests)
    # (3.00 + 0.40) × 2 + (3.00 + 0.30) = 10.10, plus 1.50 delivery
    assert (body["subtotal"], body["delivery_fee"], body["total"]) == ("10.10", "1.50", "11.60")
    syrup_line = body["items"][1]
    assert syrup_line["modifiers"][1]["modifier_name"] == "Syrup"
    assert syrup_line["modifiers"][1]["children"][0]["modifier_name"] == "Caramel"

    order = Order.objects.get()
    assert order.accept_by == NOON + timedelta(minutes=10)
    assert order.language == "en"
    assert order.delivery_floor == "2"
    assert order.items.first().product_sku == "FREDDO"
    assert order.items.first().vat_rate == 13
    caramel = OrderItemModifier.objects.get(modifier_name="Caramel")
    assert caramel.parent.modifier_name == "Syrup"
    assert caramel.group_name == "Syrup flavour"
    assert order.events.get().event_type == OrderEvent.Type.PLACED


@time_machine.travel(NOON, tick=False)
def test_each_product_keeps_its_own_note(api_client, freddo):
    with_note = {**line(freddo, "Medium"), "notes": "  Χωρίς πάγο  "}
    data = checkout(freddo, lines=[with_note, line(freddo, "Medium", quantity=2)])

    response = api_client.post(URL, data, format="json")

    assert response.status_code == 201
    assert [item["notes"] for item in response.json()["items"]] == ["Χωρίς πάγο", ""]
    assert [item.notes for item in Order.objects.get().items.all()] == ["Χωρίς πάγο", ""]


def test_a_note_longer_than_140_characters_is_refused(api_client, freddo):
    data = checkout(freddo, lines=[{**line(freddo, "Medium"), "notes": "x" * 141}])
    assert api_client.post(URL, data, format="json").status_code == 400


@time_machine.travel(NOON, tick=False)
def test_order_keeps_its_prices_when_the_menu_changes(api_client, freddo):
    api_client.post(URL, checkout(freddo), format="json", HTTP_ACCEPT_LANGUAGE="en")

    freddo.catalogue.products.update(price=Decimal("9.99"))
    freddo.product.name_el = "Νέο όνομα"
    freddo.product.save()

    item = Order.objects.get().items.get()
    assert (item.unit_price, item.product_name) == (Decimal("3.40"), "Φρέντο Εσπρέσο")


@time_machine.travel(NOON, tick=False)
def test_orders_are_saved_in_greek_for_the_store(api_client, freddo):
    response = api_client.post(URL, checkout(freddo), format="json", HTTP_ACCEPT_LANGUAGE="en")

    assert response.json()["items"][0]["product_name"] == "Φρέντο Εσπρέσο"
    assert Order.objects.get().language == "en"  # emails still go out in English


@time_machine.travel(NOON, tick=False)
def test_the_same_checkout_twice_creates_one_order(api_client, freddo):
    data = checkout(freddo)

    first = api_client.post(URL, data, format="json")
    second = api_client.post(URL, data, format="json")

    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json()["public_id"] == second.json()["public_id"]
    assert Order.objects.count() == 1


@time_machine.travel(NOON, tick=False)
def test_orders_record_whether_they_came_from_the_app(api_client, user, freddo):
    website = api_client.post(URL, checkout(freddo), format="json")
    assert Order.objects.get(number=website.json()["number"]).channel == "website"

    # The app logs in through allauth's app API and sends its session token.
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=True)
    login = api_client.post(
        "/_allauth/app/v1/auth/login",
        {"email": user.email, "password": "Coffee-lover-2026"},
        format="json",
    )
    token = login.json()["meta"]["session_token"]
    app = api_client.post(
        URL,
        checkout(freddo, customer={"name": "Maria P", "phone": "6912345678"}),
        format="json",
        HTTP_X_SESSION_TOKEN=token,
    )
    assert app.status_code == 201
    assert Order.objects.get(number=app.json()["number"]).channel == "app"


@time_machine.travel(NOON, tick=False)
def test_order_numbers_increase(api_client, freddo):
    # Three customers: one may only have 2 orders waiting (test_bot_protection.py).
    customers = [
        {"name": "Maria", "email": f"maria{n}@example.com", "phone": f"691234567{n}"}
        for n in range(3)
    ]
    numbers = [
        int(api_client.post(URL, checkout(freddo, customer=c), format="json").json()["number"])
        for c in customers
    ]
    # Consecutive here. In general a sequence may skip numbers (a failed checkout
    # uses one up, and test rollbacks don't return them), but never repeats one.
    assert numbers[0] >= 100001
    assert numbers == [numbers[0], numbers[0] + 1, numbers[0] + 2]


@time_machine.travel(NOON, tick=False)
def test_logged_in_customers_are_linked_and_use_their_account_email(auth_client, user, freddo):
    data = checkout(freddo, customer={"name": "Maria", "phone": "6912345678"})  # no email sent

    response = auth_client.post(URL, data, format="json")

    assert response.status_code == 201
    order = Order.objects.get()
    assert order.user == user
    assert order.customer_email == user.email


@time_machine.travel(NOON, tick=False)
def test_logged_in_customer_can_save_the_delivery_address(auth_client, user, freddo):
    data = checkout(freddo, customer={"name": "Maria", "phone": "6912345678"}, save_address=True)

    auth_client.post(URL, data, format="json")
    auth_client.post(URL, {**data, "idempotency_key": str(uuid4())}, format="json")  # again

    address = user.addresses.get()  # saved once, not twice
    assert (address.street, address.floor, address.doorbell_name) == ("Ermou", "2", "Papadopoulou")
    assert address.location is not None
    assert address.is_default  # their first address


@time_machine.travel(NOON, tick=False)
def test_guests_addresses_are_never_saved(api_client, freddo):
    api_client.post(URL, checkout(freddo, save_address=True), format="json")

    assert not Address.objects.exists()


@time_machine.travel(NOON, tick=False)
def test_pickup_order_has_no_address_or_fee(api_client, freddo):
    data = checkout(
        freddo, fulfilment="pickup", payment_method="pay_at_store", delivery_address=None
    )

    body = api_client.post(URL, data, format="json").json()

    assert body["delivery_fee"] == "0.00"
    assert Order.objects.get().delivery_location is None


@time_machine.travel(NOON, tick=False)
def test_prices_sent_by_the_app_are_ignored(api_client, freddo):
    data = checkout(freddo)
    data["lines"][0]["unit_price"] = "0.01"  # not a field: ignored
    data["total"] = "0.01"

    assert api_client.post(URL, data, format="json").json()["total"] == "8.30"  # 6.80 + 1.50


# --- Refusals --------------------------------------------------------------------------


def post_error(api_client, data):
    response = api_client.post(URL, data, format="json", HTTP_ACCEPT_LANGUAGE="en")
    assert response.status_code == 400, response.json()
    assert not Order.objects.exists()
    return response.json()


@time_machine.travel(NOON, tick=False)
def test_address_outside_the_zone_is_refused(api_client, freddo):
    data = checkout(freddo)
    data["delivery_address"] |= {"latitude": PIRAEUS_PORT[0], "longitude": PIRAEUS_PORT[1]}

    assert post_error(api_client, data)["code"] == "outside_delivery_zone"


@time_machine.travel(NOON, tick=False)
def test_out_of_stock_item_is_refused_with_the_line(api_client, freddo):
    catalog_services.modifier_mark_unavailable(
        store=freddo.store, modifier=freddo.option("Oat milk")
    )

    body = post_error(api_client, checkout(freddo))

    assert body["code"] == "cart_not_orderable"
    assert body["lines"] == [
        {"index": 0, "code": "modifier_unavailable", "message": "Oat milk is out of stock."}
    ]


@time_machine.travel(NOON, tick=False)
def test_below_the_delivery_minimum_is_refused(api_client, freddo):
    body = post_error(api_client, checkout(freddo, lines=[line(freddo, "Medium")]))  # 3.00 < 5.00

    assert body["problems"] == ["below_minimum"]


@time_machine.travel(datetime(2026, 12, 7, 23, 59, 30, tzinfo=STORE_TIMEZONE))
def test_closed_store_is_refused(api_client):
    store = make_store(
        open_every_day=(datetime.min.time().replace(hour=7), datetime.min.time().replace(hour=21))
    )
    make_zone(store)
    freddo = make_freddo(store)

    assert "store_not_open" in post_error(api_client, checkout(freddo))["problems"]


@time_machine.travel(NOON, tick=False)
@pytest.mark.parametrize(
    ("overrides", "code"),
    [
        ({"payment_method": "pay_at_store"}, "payment_method_not_allowed"),
        ({"fulfilment": "pickup", "payment_method": "cash"}, "payment_method_not_allowed"),
        ({"delivery_address": None}, "delivery_address_required"),
    ],
)
def test_payment_and_address_rules(api_client, freddo, overrides, code):
    assert post_error(api_client, checkout(freddo, **overrides))["code"] == code


@time_machine.travel(NOON, tick=False)
@pytest.mark.parametrize(
    "change",
    [
        lambda d: d["customer"].pop("email"),  # guests must give an email
        lambda d: d["delivery_address"].pop("floor"),  # floor is required
        lambda d: d["delivery_address"].pop("doorbell_name"),
        lambda d: d.update(lines=[]),
        lambda d: d["customer"].update(phone="123"),
    ],
)
def test_invalid_checkout_data(api_client, freddo, change):
    data = checkout(freddo)
    change(data)
    assert api_client.post(URL, data, format="json").status_code == 400


# --- After placing ---------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_order_placed_is_announced_only_after_commit(
    api_client, freddo, django_capture_on_commit_callbacks
):
    received = []

    def listener(sender, order, **kwargs):
        received.append(order.number)

    order_placed.connect(listener)
    try:
        with django_capture_on_commit_callbacks() as callbacks:
            api_client.post(URL, checkout(freddo), format="json")
            assert received == []  # not yet: the transaction isn't committed
        for callback in callbacks:
            callback()
    finally:
        order_placed.disconnect(listener)

    assert received == [Order.objects.get().number]


@time_machine.travel(NOON, tick=False)
def test_order_page_by_tracking_id(api_client, freddo, django_assert_max_num_queries):
    public_id = api_client.post(URL, checkout(freddo), format="json").json()["public_id"]

    # order + store, items, options, timeline, discounts, points and stamps earned
    with django_assert_max_num_queries(7):
        response = api_client.get(reverse("orders:detail", args=[public_id]))

    assert response.status_code == 200
    assert response.json()["status"] == OrderStatus.PENDING
    assert api_client.get(reverse("orders:detail", args=[uuid4()])).status_code == 404


def test_admin_order_pages_open(admin_client):
    assert admin_client.get(reverse("admin:orders_order_changelist")).status_code == 200
