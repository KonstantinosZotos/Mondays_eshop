"""Automatic coupons: a discount every order gets without a code (e.g. a permanent 10%)."""

from decimal import Decimal

import pytest
import time_machine

from apps.loyalty.tests.test_stamps import card, give, lines  # noqa: F401  (card: a fixture)
from apps.orders.models import Order, OrderDiscount
from apps.orders.tests.test_place_order import checkout
from apps.promotions.models import Coupon, CouponRedemption
from apps.promotions.tests.factories import make_coupon
from apps.promotions.tests.test_coupons import NOON, PLACE, freddo, quote  # noqa: F401
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db


def make_automatic(**fields) -> Coupon:
    defaults = {"code": "", "is_automatic": True, "title_el": "Έκπτωση e-shop"}
    return make_coupon(
        **{**defaults, **fields, "title_en": fields.get("title_en", "E-shop discount")}
    )


@time_machine.travel(NOON, tick=False)
def test_applies_without_a_code(api_client, freddo):  # noqa: F811
    make_automatic()

    body = quote(api_client, freddo, "")  # 2 × 3.40

    assert body["discounts"] == [
        {"source": "automatic", "code": "", "description": "E-shop discount", "amount": "0.68"}
    ]
    assert (body["subtotal"], body["discount_total"], body["total"]) == ("6.80", "0.68", "7.62")


@time_machine.travel(NOON, tick=False)
def test_a_coupon_code_applies_on_what_is_left(api_client, freddo):  # noqa: F811
    make_automatic()
    make_coupon("EXTRA20", value=Decimal("20"))

    body = quote(api_client, freddo, "EXTRA20")

    # 10% of 6.80 = 0.68, then 20% of the 6.12 left = 1.22
    assert [(d["source"], d["amount"]) for d in body["discounts"]] == [
        ("automatic", "0.68"),
        ("coupon", "1.22"),
    ]
    assert body["total"] == "6.40"  # 6.80 + 1.50 delivery - 1.90


@time_machine.travel(NOON, tick=False)
def test_its_code_cannot_be_typed_to_get_it_twice(api_client, freddo):  # noqa: F811
    automatic = make_automatic()

    body = quote(api_client, freddo, automatic.code)

    assert body["coupon_error"]["code"] == "not_found"
    assert [d["source"] for d in body["discounts"]] == ["automatic"]


@time_machine.travel(NOON, tick=False)
def test_the_biggest_one_that_fits_applies(api_client, freddo):  # noqa: F811
    make_automatic(value=Decimal("10"))
    make_automatic(value=Decimal("15"), min_order_total=Decimal("50.00"))  # cart too small
    make_automatic(value=Decimal("30")).stores.add(make_store(slug="elsewhere"))  # other store
    make_automatic(value=Decimal("25"), fulfilment="pickup")  # this is delivery
    make_automatic(value=Decimal("12"))

    body = quote(api_client, freddo, "")

    assert [d["amount"] for d in body["discounts"]] == ["0.82"]  # 12% of 6.80


@time_machine.travel(NOON, tick=False)
def test_the_environmental_tax_is_not_discounted(api_client, freddo):  # noqa: F811
    make_automatic()
    freddo.product.includes_environmental_tax = True
    freddo.product.save()

    body = quote(api_client, freddo, "")

    assert body["discounts"][0]["amount"] == "0.66"  # 10% of 2 × (3.40 - 0.10)


@time_machine.travel(NOON, tick=False)
def test_a_card_reward_is_worth_the_reduced_price(auth_client, user, freddo, card):  # noqa: F811
    make_automatic(combinable_with_loyalty=True)
    give(user, card, 3)  # a full card

    body = quote(auth_client, freddo, "", lines=lines(freddo, plain=1, oat=2))

    # 10% of 9.80 = 0.98; the free coffee (3.00) is then worth 2.70, so the
    # discounts add up to exactly its price and 10% of the rest.
    assert [(d["source"], d["amount"]) for d in body["discounts"]] == [
        ("automatic", "0.98"),
        ("stamp_reward", "2.70"),
    ]
    assert body["total"] == "7.62"  # 9.80 - 3.00 - 0.68 + 1.50 delivery


@time_machine.travel(NOON, tick=False)
def test_one_that_does_not_combine_keeps_the_card_for_later(auth_client, user, freddo, card):  # noqa: F811
    make_automatic()  # "combine with points and stamps" is off by default
    give(user, card, 3)

    body = quote(auth_client, freddo, "", lines=lines(freddo, plain=1, oat=2))

    assert [d["source"] for d in body["discounts"]] == ["automatic"]
    assert body["stamp_cards"][0]["reward"] == "blocked"


@time_machine.travel(NOON, tick=False)
def test_the_order_saves_the_discount_and_its_use(api_client, freddo):  # noqa: F811
    automatic = make_automatic()

    response = api_client.post(PLACE, checkout(freddo), format="json")

    assert response.status_code == 201, response.json()
    assert response.json()["total"] == "7.62"
    saved = OrderDiscount.objects.get()
    assert (saved.source, saved.code, saved.description, saved.amount) == (
        "automatic",
        "",
        "Έκπτωση e-shop",  # in Greek, for the store
        Decimal("0.68"),
    )
    use = CouponRedemption.objects.get()
    assert (use.coupon, use.order) == (automatic, Order.objects.get())


@time_machine.travel(NOON, tick=False)
def test_customers_can_use_it_on_every_order(api_client, freddo):  # noqa: F811
    make_automatic(usage_limit_per_customer=None)

    for _ in range(2):
        response = api_client.post(PLACE, checkout(freddo), format="json")
        assert response.json()["discount_total"] == "0.68"


def test_an_automatic_coupon_gets_a_code_of_its_own():
    first, second = make_automatic(), make_automatic()

    assert first.code.startswith("AUTO-") and first.code != second.code


def test_admin_rules(rf, admin_user):
    from django.contrib import admin

    request = rf.get("/")
    request.user = admin_user
    form_class = admin.site._registry[Coupon].get_form(request)
    data = {
        "code": "",
        "title_el": "Έκπτωση e-shop",
        "discount_type": "percentage",
        "value": "10",
        "min_order_total": "0",
        "fulfilment": "any",
        "usage_limit_per_customer": "",
        "is_active": "on",
        "allow_guests": "on",
    }

    without_code = form_class(data=data)
    automatic = form_class(data={**data, "is_automatic": "on"})
    automatic_free_item = form_class(
        data={**data, "is_automatic": "on", "discount_type": "free_product", "value": "0"}
    )

    assert "code" in without_code.errors
    assert automatic.is_valid(), automatic.errors
    assert "discount_type" in automatic_free_item.errors
