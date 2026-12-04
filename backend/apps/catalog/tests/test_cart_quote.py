"""POST /api/v1/stores/<slug>/cart/quote/: the server's price for a whole cart."""

from datetime import time

import pytest
from django.urls import reverse

from apps.catalog import services
from apps.catalog.tests.factories import make_freddo
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db


@pytest.fixture
def freddo():
    return make_freddo(make_store(delivery_fee="1.50", min_order_for_delivery="8.00"))


def quote(api_client, freddo, lines, fulfilment="delivery", slug="test-store"):
    return api_client.post(
        reverse("catalog:cart-quote", args=[slug]),
        {"fulfilment": fulfilment, "lines": lines},
        format="json",
    )


def freddo_line(freddo, *names, quantity=1, syrup_flavour=None):
    choices = [{"modifier_id": freddo.option(name).pk, "children": []} for name in names]
    if syrup_flavour:
        choices.append(
            {
                "modifier_id": freddo.option("Syrup").pk,
                "children": [{"modifier_id": freddo.option(syrup_flavour).pk}],
            }
        )
    return {"product_id": freddo.product.pk, "quantity": quantity, "choices": choices}


def test_prices_lines_and_adds_the_delivery_fee(api_client, freddo):
    response = quote(
        api_client,
        freddo,
        [
            freddo_line(freddo, "Medium", "Oat milk", quantity=2),  # (3.00 + 0.40) × 2
            freddo_line(freddo, "Sweet", syrup_flavour="Caramel"),  # 3.00 + 0.30
        ],
    )

    assert response.status_code == 200
    body = response.json()
    assert [line["total"] for line in body["lines"]] == ["6.80", "3.30"]
    assert body["subtotal"] == "10.10"
    assert body["delivery_fee"] == "1.50"
    assert body["total"] == "11.60"
    assert body["problems"] == []
    assert body["can_checkout"] is True


def test_pickup_has_no_fee_and_no_minimum(api_client, freddo):
    body = quote(api_client, freddo, [freddo_line(freddo, "Medium")], fulfilment="pickup").json()

    assert body["delivery_fee"] == "0.00"
    assert body["amount_to_minimum"] == "0.00"
    assert body["can_checkout"] is True


def test_below_the_delivery_minimum(api_client, freddo):
    body = quote(api_client, freddo, [freddo_line(freddo, "Medium")]).json()

    assert body["amount_to_minimum"] == "5.00"  # 8.00 minimum - 3.00
    assert body["problems"] == ["below_minimum"]
    assert body["can_checkout"] is False


def test_a_line_that_cant_be_ordered_is_flagged_not_fatal(api_client, freddo):
    services.modifier_mark_unavailable(store=freddo.store, modifier=freddo.option("Oat milk"))

    body = quote(
        api_client,
        freddo,
        [freddo_line(freddo, "Medium", "Oat milk"), freddo_line(freddo, "Medium", quantity=3)],
    ).json()

    unavailable, fine = body["lines"]
    assert unavailable["error_code"] == "modifier_unavailable"
    assert unavailable["total"] is None
    assert fine["total"] == "9.00"
    assert body["subtotal"] == "9.00"  # only the lines that can be ordered
    assert body["problems"] == ["unavailable_items"]


def test_closed_store_and_missing_option_are_problems(api_client):
    store = make_store(open_every_day=(time(0, 0), time(0, 1)), offers_delivery=False)
    freddo = make_freddo(store)

    body = quote(api_client, freddo, [freddo_line(freddo, "Medium")]).json()

    assert set(body["problems"]) >= {"store_not_open", "fulfilment_unavailable"}


def test_empty_cart(api_client, freddo):
    assert quote(api_client, freddo, []).json()["problems"] == ["empty", "below_minimum"]


@pytest.mark.parametrize(
    "lines",
    [
        [{"product_id": 1, "quantity": 0}],
        [{"product_id": 1, "quantity": 100}],
        [{"quantity": 1}],
        [
            {
                "product_id": 1,
                "quantity": 1,
                "choices": [
                    {
                        "modifier_id": 1,
                        "children": [
                            {
                                "modifier_id": 2,
                                "children": [{"modifier_id": 3}],
                            }  # three levels deep
                        ],
                    }
                ],
            }
        ],
    ],
)
def test_invalid_requests_are_rejected(api_client, freddo, lines):
    assert quote(api_client, freddo, lines).status_code == 400


def test_unknown_store_is_404(api_client, freddo):
    assert quote(api_client, freddo, [], slug="nope").status_code == 404
