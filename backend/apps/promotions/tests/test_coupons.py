"""Coupons at checkout: the quote shows the discount, placing the order saves it."""

from datetime import datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
import time_machine
from django.urls import reverse

from apps.catalog.tests.factories import make_category, make_freddo, make_product
from apps.orders import workflow
from apps.orders.models import Order
from apps.orders.tests.test_place_order import checkout, line
from apps.promotions.models import Coupon, CouponRedemption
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


def quote(client, freddo, code, lines=None, fulfilment="delivery", **extra):
    body = {
        "store": freddo.store.slug,
        "fulfilment": fulfilment,
        "lines": lines or [line(freddo, "Medium", "Oat milk", quantity=2)],  # 2 × 3.40
        "coupon_code": code,
        **extra,
    }
    response = client.post(QUOTE, body, format="json", HTTP_ACCEPT_LANGUAGE="en")
    assert response.status_code == 200, response.json()
    return response.json()


# --- The quote --------------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_quote_shows_the_discount(api_client, freddo):
    make_coupon("SUMMER10")

    body = quote(api_client, freddo, "summer10")  # any case

    assert body["coupon_error"] is None
    assert body["discounts"] == [
        {
            "source": "coupon",
            "code": "SUMMER10",
            "description": "SUMMER10 · 10% off",
            "amount": "0.68",
        }
    ]
    assert (body["subtotal"], body["discount_total"], body["total"]) == ("6.80", "0.68", "7.62")


@time_machine.travel(NOON, tick=False)
def test_free_delivery_lowers_the_fee_only(api_client, freddo):
    make_coupon("FREEDEL", discount_type="free_delivery", value=0)

    body = quote(api_client, freddo, "FREEDEL")

    assert (body["discount_total"], body["total"]) == ("1.50", "6.80")


@time_machine.travel(NOON, tick=False)
def test_free_product_makes_the_cheaper_unit_free(api_client, freddo):
    make_coupon("FREEFREDDO", discount_type="free_product", value=0).products.add(freddo.product)

    lines = [line(freddo, "Medium", "Oat milk"), line(freddo, "Medium")]  # 3.40 and 3.00
    body = quote(api_client, freddo, "FREEFREDDO", lines=lines)

    assert body["discount_total"] == "3.00"


@time_machine.travel(NOON, tick=False)
def test_the_delivery_minimum_counts_after_the_discount(api_client, freddo):
    make_coupon("TWO", discount_type="fixed_amount", value=Decimal("2.00"))

    body = quote(api_client, freddo, "TWO")  # 6.80 - 2.00 = 4.80, below 5.00

    assert body["problems"] == ["below_minimum"]
    assert body["amount_to_minimum"] == "0.20"
    assert body["can_checkout"] is False


@time_machine.travel(NOON, tick=False)
@pytest.mark.parametrize(
    ("coupon", "code"),
    [
        ({"is_active": False}, "not_found"),
        ({"valid_until": NOON - timedelta(minutes=1)}, "expired"),
        ({"valid_from": NOON + timedelta(days=1)}, "not_started"),
        ({"min_order_total": Decimal("8.00")}, "below_minimum"),
        ({"fulfilment": "pickup"}, "wrong_fulfilment"),
        ({"allow_guests": False}, "login_required"),
        ({"usage_limit_total": 0}, "used_up"),
    ],
)
def test_coupons_that_cannot_be_used_explain_why(api_client, freddo, coupon, code):
    make_coupon("SUMMER10", **coupon)

    body = quote(api_client, freddo, "SUMMER10")

    assert body["coupon_error"]["code"] == code
    assert body["discounts"] == []
    assert body["total"] == "8.30"  # 6.80 + 1.50, no discount


@time_machine.travel(NOON, tick=False)
def test_error_messages_are_in_the_customers_language(api_client, freddo):
    make_coupon("SUMMER10", min_order_total=Decimal("8.00"))

    english = quote(api_client, freddo, "SUMMER10")["coupon_error"]["message"]
    greek = api_client.post(
        QUOTE,
        {
            "store": freddo.store.slug,
            "fulfilment": "delivery",
            "coupon_code": "SUMMER10",
            "lines": [line(freddo, "Medium")],
        },
        format="json",
        HTTP_ACCEPT_LANGUAGE="el",
    ).json()["coupon_error"]["message"]

    assert english == "This coupon is for orders of 8.00 € or more."
    assert greek == "Το κουπόνι ισχύει για παραγγελίες από 8,00 € και πάνω."


@time_machine.travel(NOON, tick=False)
def test_other_store_and_other_products(api_client, freddo):
    make_coupon("ELSEWHERE").stores.add(make_store(slug="other"))
    make_coupon("SWEETS").products.add(make_product())

    assert quote(api_client, freddo, "ELSEWHERE")["coupon_error"]["code"] == "wrong_store"
    assert quote(api_client, freddo, "SWEETS")["coupon_error"]["code"] == "no_matching_items"
    assert quote(api_client, freddo, "NOPE")["coupon_error"]["code"] == "not_found"


@time_machine.travel(NOON, tick=False)
def test_free_product_from_a_whole_category(api_client, freddo):
    make_coupon("ANYCOFFEE", discount_type="free_product", value=0).categories.add(
        freddo.product.category
    )

    assert quote(api_client, freddo, "ANYCOFFEE")["discount_total"] == "3.40"  # 1 of 2 × 3.40


@time_machine.travel(NOON, tick=False)
def test_free_product_asks_to_add_one(api_client, freddo):
    coupon = make_coupon("FREEBIE", discount_type="free_product", value=0)
    coupon.products.add(make_product(name_en="Brownie"), make_product(name_en="Cookie"))

    error = quote(api_client, freddo, "FREEBIE")["coupon_error"]

    assert error["code"] == "add_free_product"
    assert error["message"] == "Add one of these to your cart to get it free: Brownie, Cookie."


# --- Placing the order --------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_the_order_saves_the_discount_and_the_use(api_client, freddo):
    make_coupon("SUMMER10")

    response = api_client.post(PLACE, checkout(freddo, coupon_code="SUMMER10"), format="json")

    assert response.status_code == 201, response.json()
    body = response.json()
    assert (body["subtotal"], body["discount_total"], body["total"]) == ("6.80", "0.68", "7.62")
    assert body["discounts"][0]["description"] == "SUMMER10 · 10% έκπτωση"  # Greek, for the store
    use = CouponRedemption.objects.get()
    assert (use.order, use.customer_email, use.discount_amount) == (
        Order.objects.get(),
        "maria@example.com",
        Decimal("0.68"),
    )


@time_machine.travel(NOON, tick=False)
def test_one_use_per_customer_by_default(api_client, freddo):
    make_coupon("SUMMER10")
    api_client.post(PLACE, checkout(freddo, coupon_code="SUMMER10"), format="json")

    again = api_client.post(PLACE, checkout(freddo, coupon_code="summer10"), format="json")

    assert again.status_code == 400
    assert again.json()["code"] == "coupon_invalid"
    assert quote(api_client, freddo, "SUMMER10", email="MARIA@example.com")["coupon_error"][
        "code"
    ] == ("already_used")
    assert Order.objects.count() == 1


@time_machine.travel(NOON, tick=False)
def test_the_last_use_goes_to_one_customer_only(api_client, freddo):
    make_coupon("LAST", usage_limit_total=1, usage_limit_per_customer=None)
    api_client.post(PLACE, checkout(freddo, coupon_code="LAST"), format="json")

    other = checkout(freddo, coupon_code="LAST")
    other["customer"]["email"] = "nikos@example.com"
    response = api_client.post(PLACE, other, format="json", HTTP_ACCEPT_LANGUAGE="en")

    assert response.json()["detail"] == "This coupon has been used up."


@time_machine.travel(NOON, tick=False)
def test_a_failed_order_gives_the_use_back(api_client, freddo, django_capture_on_commit_callbacks):
    make_coupon("SUMMER10")
    api_client.post(PLACE, checkout(freddo, coupon_code="SUMMER10"), format="json")
    order = Order.objects.get()

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_cancel_by_customer(order=order)

    assert CouponRedemption.objects.get().is_void
    assert quote(api_client, freddo, "SUMMER10", email="maria@example.com")["coupon_error"] is None


@time_machine.travel(NOON, tick=False)
def test_first_order_only(auth_client, user, freddo):
    make_coupon("WELCOME", first_order_only=True, allow_guests=False)

    assert quote(auth_client, freddo, "WELCOME")["coupon_error"] is None
    data = checkout(freddo, customer={"name": "Maria", "phone": "6912345678"})
    auth_client.post(PLACE, {**data, "idempotency_key": str(uuid4())}, format="json")  # no coupon
    assert quote(auth_client, freddo, "WELCOME")["coupon_error"]["code"] == "first_order_only"


def test_codes_are_saved_in_capitals():
    assert make_coupon(" summer-10 ").code == "SUMMER-10"
    assert Coupon.objects.filter(code__iexact="Summer-10").exists()


def test_admin_coupon_pages_open(admin_client):
    make_coupon("SUMMER10")
    assert admin_client.get(reverse("admin:promotions_coupon_changelist")).status_code == 200
    assert admin_client.get(reverse("admin:promotions_coupon_add")).status_code == 200


def test_admin_free_product_needs_products_or_categories(rf, admin_user):
    from django.contrib import admin

    request = rf.get("/")
    request.user = admin_user
    form_class = admin.site._registry[Coupon].get_form(request)
    data = {
        "code": "FREE",
        "title_el": "Δωρεάν καφές",
        "discount_type": "free_product",
        "value": "0",
        "min_order_total": "0",
        "fulfilment": "any",
        "usage_limit_per_customer": "1",
        "is_active": "on",
    }

    without = form_class(data=data)
    with_category = form_class(data={**data, "categories": [make_category().pk]})

    assert not without.is_valid()
    assert "επιλέξτε τα προϊόντα ή τις κατηγορίες" in str(without.errors)  # admin is in Greek
    assert with_category.is_valid(), with_category.errors
