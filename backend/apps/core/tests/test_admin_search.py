"""Admin search ignores Greek accents and case: «μπαρα» finds «Μπάρα»."""

import pytest
from django.contrib import admin
from django.urls import reverse

from apps.accounts.models import User
from apps.catalog.models import Product
from apps.catalog.tests.factories import make_product
from apps.orders.models import Order
from apps.orders.tests.factories import make_order

pytestmark = pytest.mark.django_db


def changelist(model) -> str:
    return reverse(f"admin:{model._meta.app_label}_{model._meta.model_name}_changelist")


def found(admin_client, model, query: str) -> list:
    response = admin_client.get(changelist(model), {"q": query})
    assert response.status_code == 200
    return list(response.context["cl"].queryset)


@pytest.mark.parametrize("query", ["μπαρα", "ΜΠΑΡΑ", "Μπάρα", "μπάρ"])
def test_products_are_found_with_or_without_accents(admin_client, query):
    bar = make_product(name_el="Μπάρα βρώμης", name_en="Oat bar")
    make_product(name_el="Χυμός πορτοκάλι", name_en="Orange juice")

    assert found(admin_client, Product, query) == [bar]


def test_products_with_only_a_greek_name_are_found_in_the_english_admin(admin_client):
    cookies = make_product(name_el="Mini cookies", name_en=None)  # as the menu import leaves them

    response = admin_client.get(
        changelist(Product), {"q": "mini cookies"}, HTTP_ACCEPT_LANGUAGE="en"
    )

    assert list(response.context["cl"].queryset) == [cookies]


def test_customers_are_found_by_name_without_accents(admin_client):
    maria = User.objects.create_user(
        email="maria@example.com", first_name="Μαρία", last_name="Παπαδάκη"
    )

    assert found(admin_client, User, "παπαδακη") == [maria]


def test_orders_are_found_by_customer_name_without_accents(admin_client):
    order = make_order()
    order.customer_name = "Γιώργος Νικολάου"
    order.save(update_fields=["customer_name"])

    assert found(admin_client, Order, "νικολαου") == [order]


@pytest.mark.parametrize(
    "model_admin",
    [model_admin for model_admin in admin.site._registry.values() if model_admin.search_fields],
    ids=lambda model_admin: model_admin.model.__name__,
)
def test_every_admin_search_box_works_with_greek(admin_client, model_admin):
    assert admin_client.get(changelist(model_admin.model), {"q": "μπαρα"}).status_code == 200
