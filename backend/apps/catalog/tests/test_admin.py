"""HQ admin pages open, and the catalogue action works."""

import pytest
from django.urls import reverse

from apps.catalog.models import CatalogueProduct, Category
from apps.catalog.tests.factories import make_freddo, make_product
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db

MODELS = [
    "category",
    "product",
    "catalogue",
    "modifiergroup",
    "modifier",
    "storeproductavailability",
    "storemodifieravailability",
]


@pytest.fixture
def freddo():
    return make_freddo(make_store())


@pytest.mark.parametrize("model", MODELS)
def test_list_and_add_pages_open(admin_client, freddo, model):
    assert admin_client.get(reverse(f"admin:catalog_{model}_changelist")).status_code == 200
    assert admin_client.get(reverse(f"admin:catalog_{model}_add")).status_code == 200


@pytest.mark.parametrize(
    "obj", ["product", "catalogue", "sugar"], ids=["product", "catalogue", "modifier group"]
)
def test_change_pages_open(admin_client, freddo, obj):
    instance = getattr(freddo, obj)
    url = reverse(f"admin:catalog_{instance._meta.model_name}_change", args=[instance.pk])
    assert admin_client.get(url).status_code == 200


def test_add_missing_products_action(admin_client, freddo):
    make_product()

    admin_client.post(
        reverse("admin:catalog_catalogue_changelist"),
        {"action": "add_missing_products", "_selected_action": [freddo.catalogue.pk]},
    )

    assert CatalogueProduct.objects.filter(catalogue=freddo.catalogue).count() == 2


def test_typed_sort_order_is_kept_and_blank_goes_last(admin_client):
    add_url = reverse("admin:catalog_category_add")
    form = {"name_el": "Α", "name_en": "A", "is_active": "on"}

    admin_client.post(add_url, {**form, "slug": "first", "sort_order": 0})
    admin_client.post(add_url, {**form, "slug": "second", "sort_order": 0})
    admin_client.post(add_url, {**form, "slug": "typed", "sort_order": 50})

    orders = dict(Category.objects.values_list("slug", "sort_order"))
    assert orders["second"] > orders["first"]
    assert orders["typed"] == 50
