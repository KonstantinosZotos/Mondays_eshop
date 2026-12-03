"""Smoke tests: the admin pages HQ uses open and the zone import works."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client
from django.urls import reverse

from apps.accounts.models import User
from apps.stores.tests.factories import make_store, make_zone
from apps.stores.tests.test_zone_import import GEOJSON

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin_client() -> Client:
    admin = User.objects.create_superuser(email="hq@example.com", password="x")
    client = Client()
    client.force_login(admin)
    return client


def test_store_pages_open(admin_client):
    store = make_store()
    make_zone(store)

    for url in [
        reverse("admin:stores_store_changelist"),
        reverse("admin:stores_store_add"),
        reverse("admin:stores_store_change", args=[store.pk]),
        reverse("admin:stores_deliveryzone_changelist"),
        reverse("admin:stores_deliveryzone_change", args=[store.delivery_zones.get().pk]),
        reverse("admin:stores_deliveryzone_import"),
    ]:
        assert admin_client.get(url).status_code == 200, url


def test_zone_import_page(admin_client):
    store = make_store()

    response = admin_client.post(
        reverse("admin:stores_deliveryzone_import"),
        {"store": store.pk, "file": SimpleUploadedFile("zones.geojson", GEOJSON.encode())},
    )

    assert response.status_code == 302
    assert store.delivery_zones.count() == 1


def test_zone_import_page_shows_errors(admin_client):
    store = make_store()

    response = admin_client.post(
        reverse("admin:stores_deliveryzone_import"),
        {"store": store.pk, "file": SimpleUploadedFile("zones.geojson", b"broken")},
    )

    assert response.status_code == 200
    assert response.context["form"].errors["file"]
    assert store.delivery_zones.count() == 0
