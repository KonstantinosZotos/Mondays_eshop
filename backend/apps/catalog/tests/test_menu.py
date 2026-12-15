from datetime import timedelta
from decimal import Decimal

import pytest
import time_machine
from django.urls import reverse
from django.utils import timezone

from apps.catalog import services
from apps.catalog.models import Modifier
from apps.catalog.tests.factories import (
    attach,
    make_catalogue,
    make_category,
    make_freddo,
    make_group,
    make_product,
    set_price,
)
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db


def menu_url(slug: str = "test-store") -> str:
    return reverse("catalog:store-menu", args=[slug])


def first_product(api_client, slug: str = "test-store") -> dict:
    return api_client.get(menu_url(slug)).json()["categories"][0]["products"][0]


def product_names(body: dict) -> list[str]:
    return [p["name"] for category in body["categories"] for p in category["products"]]


# --- Shape -------------------------------------------------------------------------


def test_menu_is_public_and_has_the_full_tree(api_client):
    make_freddo(make_store())

    response = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en")

    assert response.status_code == 200
    body = response.json()
    assert body["store"] == "test-store"
    assert body["currency"] == "EUR"
    product = body["categories"][0]["products"][0]
    assert product["name"] == "Freddo Espresso"
    assert product["price"] == "3.00"
    assert product["is_available"] is True
    assert [g["name"] for g in product["modifier_groups"]] == ["Sugar", "Milk", "Extras"]
    syrup = product["modifier_groups"][2]["modifiers"][1]
    assert syrup["name"] == "Syrup"
    assert syrup["price"] == "0.30"
    assert syrup["groups"][0]["name"] == "Syrup flavour"
    assert [m["name"] for m in syrup["groups"][0]["modifiers"]] == ["Caramel", "Vanilla"]


def test_names_follow_the_request_language(api_client):
    make_freddo(make_store())

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="el").json()

    assert product_names(body) == ["Φρέντο Εσπρέσο"]


def test_categories_and_products_follow_sort_order(api_client):
    store = make_store()
    catalogue = make_catalogue(stores=[store])
    drinks = make_category(name_en="Drinks", sort_order=2)
    food = make_category(name_en="Food", sort_order=1)
    for name, category, order in [("Tea", drinks, 2), ("Coffee", drinks, 1), ("Toast", food, 1)]:
        set_price(catalogue, make_product(name_en=name, category=category, sort_order=order), "1")

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en").json()

    assert [c["name"] for c in body["categories"]] == ["Food", "Drinks"]
    assert product_names(body) == ["Toast", "Coffee", "Tea"]


def test_unknown_store_is_404(api_client):
    assert api_client.get(menu_url("nope")).status_code == 404


# --- What is hidden ----------------------------------------------------------------


def test_hidden_products_are_left_out(api_client):
    store = make_store()
    catalogue = make_catalogue(stores=[store])
    hidden_category = make_category(is_active=False)
    set_price(catalogue, make_product(name_en="Shown"), "1")
    set_price(catalogue, make_product(name_en="Inactive", is_active=False), "1")
    set_price(catalogue, make_product(name_en="In hidden category", category=hidden_category), "1")
    set_price(catalogue, make_product(name_en="Unticked in catalogue"), "1", is_available=False)
    make_product(name_en="Not in catalogue")

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en").json()

    assert product_names(body) == ["Shown"]


def test_store_without_catalogue_or_with_inactive_catalogue_sells_nothing(api_client):
    make_store(slug="no-catalogue")
    inactive_store = make_store(slug="inactive-catalogue")
    catalogue = make_catalogue(stores=[inactive_store], is_active=False)
    set_price(catalogue, make_product(), "1")

    assert api_client.get(menu_url("no-catalogue")).json()["categories"] == []
    assert api_client.get(menu_url("inactive-catalogue")).json()["categories"] == []


def test_each_store_gets_its_own_catalogue_prices(api_client):
    athens, london = make_store(slug="athens"), make_store(slug="london")
    product = make_product()
    set_price(make_catalogue(name="Greece", stores=[athens]), product, "3.00")
    set_price(make_catalogue(name="UK", currency="GBP", stores=[london]), product, "3.50")

    london_menu = api_client.get(menu_url("london")).json()

    assert london_menu["currency"] == "GBP"
    assert london_menu["categories"][0]["products"][0]["price"] == "3.50"


def test_inactive_modifiers_and_empty_groups_are_left_out(api_client):
    freddo = make_freddo(make_store())
    Modifier.objects.filter(group=freddo.milk).update(is_active=False)

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en").json()

    groups = body["categories"][0]["products"][0]["modifier_groups"]
    assert [g["name"] for g in groups] == ["Sugar", "Extras"]


# --- Out of stock: shown greyed out ------------------------------------------------


def test_out_of_stock_items_are_shown_as_unavailable(api_client):
    freddo = make_freddo(make_store())
    services.modifier_mark_unavailable(store=freddo.store, modifier=freddo.option("Oat milk"))

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en").json()

    milk = body["categories"][0]["products"][0]["modifier_groups"][1]
    assert {m["name"]: m["is_available"] for m in milk["modifiers"]} == {
        "Fresh milk": True,
        "Oat milk": False,
    }


def test_out_of_stock_only_affects_that_store(api_client):
    freddo = make_freddo(make_store(slug="a"))
    other = make_store(slug="b")
    freddo.catalogue.store_links.create(store=other)
    services.product_mark_unavailable(store=freddo.store, product=freddo.product)

    assert first_product(api_client, "a")["is_available"] is False
    assert first_product(api_client, "b")["is_available"] is True


def test_out_of_stock_until_reactivated_is_shown_as_unavailable(api_client):
    freddo = make_freddo(make_store())
    services.product_mark_unavailable(store=freddo.store, product=freddo.product, indefinitely=True)

    with time_machine.travel(timezone.now() + timedelta(days=3)):
        assert first_product(api_client)["is_available"] is False


def test_product_is_unavailable_when_a_required_group_is_all_out_of_stock(api_client):
    freddo = make_freddo(make_store())
    for modifier in freddo.sugar.modifiers.all():
        services.modifier_mark_unavailable(store=freddo.store, modifier=modifier)

    product = api_client.get(menu_url()).json()["categories"][0]["products"][0]

    assert product["is_available"] is False


def test_modifier_is_unavailable_when_its_required_nested_group_is_all_out_of_stock(api_client):
    freddo = make_freddo(make_store())
    for modifier in freddo.flavour.modifiers.all():
        services.modifier_mark_unavailable(store=freddo.store, modifier=modifier)

    body = api_client.get(menu_url(), HTTP_ACCEPT_LANGUAGE="en").json()

    product = body["categories"][0]["products"][0]
    syrup = product["modifier_groups"][2]["modifiers"][1]
    assert syrup["is_available"] is False
    assert product["is_available"] is True  # extras are optional


# --- Performance -------------------------------------------------------------------


def test_menu_uses_a_fixed_number_of_queries(api_client, django_assert_num_queries):
    store = make_store()
    catalogue = make_catalogue(stores=[store])
    category = make_category()
    milk = make_group("Milk", options=[("Fresh", "0"), ("Oat", "0.40")])
    for _ in range(10):
        product = make_product(category=category)
        set_price(catalogue, product, "2.50")
        attach(product, milk)

    # store + catalogue + products + groups + nested groups + modifiers
    # + modifier prices + out-of-stock products + out-of-stock modifiers,
    # whatever the number of products.
    with django_assert_num_queries(9):
        response = api_client.get(menu_url())

    assert len(response.json()["categories"][0]["products"]) == 10
    assert response.json()["categories"][0]["products"][0]["price"] == str(Decimal("2.50"))
