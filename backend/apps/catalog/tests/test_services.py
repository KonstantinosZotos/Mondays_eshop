from datetime import datetime, time, timedelta

import pytest
import time_machine
from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.catalog import services
from apps.catalog.models import CatalogueProduct, StoreProductAvailability, out_of_stock_at
from apps.catalog.tests.factories import make_catalogue, make_product, set_price
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db

MONDAY_10AM = datetime(2026, 12, 7, 10, 0, tzinfo=STORE_TIMEZONE)


@time_machine.travel(MONDAY_10AM)
def test_out_of_stock_lasts_until_the_store_closes_by_default():
    store = make_store(open_every_day=(time(7), time(21)))

    entry = services.product_mark_unavailable(store=store, product=make_product())

    assert entry.unavailable_until == datetime(2026, 12, 7, 21, 0, tzinfo=STORE_TIMEZONE)


@time_machine.travel(MONDAY_10AM)
def test_marking_again_updates_the_time_instead_of_adding_a_row():
    store, product = make_store(), make_product()
    later = timezone.now() + timedelta(hours=5)

    services.product_mark_unavailable(store=store, product=product)
    services.product_mark_unavailable(store=store, product=product, until=later)

    assert StoreProductAvailability.objects.get().unavailable_until == later


@time_machine.travel(MONDAY_10AM)
def test_out_of_stock_until_reactivated_has_no_end():
    store, product = make_store(open_every_day=(time(7), time(21))), make_product()

    entry = services.product_mark_unavailable(store=store, product=product, indefinitely=True)

    assert entry.unavailable_until is None


def test_until_reactivated_stays_out_of_stock_days_later():
    store, product = make_store(), make_product()
    services.product_mark_unavailable(store=store, product=product, indefinitely=True)

    in_a_week = timezone.now() + timedelta(days=7)
    still_out = StoreProductAvailability.objects.filter(out_of_stock_at(in_a_week))

    assert list(still_out.values_list("product_id", flat=True)) == [product.pk]


def test_until_in_the_past_is_rejected():
    with pytest.raises(ValidationError):
        services.product_mark_unavailable(
            store=make_store(), product=make_product(), until=timezone.now() - timedelta(minutes=1)
        )


def test_mark_available_removes_the_entry():
    store, product = make_store(), make_product()
    services.product_mark_unavailable(store=store, product=product)

    services.product_mark_available(store=store, product=product)

    assert not StoreProductAvailability.objects.exists()


def test_add_missing_products_adds_them_unavailable_at_zero():
    catalogue = make_catalogue()
    already_priced = make_product()
    set_price(catalogue, already_priced, "3.00")
    missing = make_product()
    make_product(is_active=False)

    added = services.catalogue_add_missing_products(catalogue=catalogue)

    assert added == 1
    new_entry = CatalogueProduct.objects.get(product=missing)
    assert (str(new_entry.price), new_entry.is_available) == ("0.00", False)
    assert str(CatalogueProduct.objects.get(product=already_priced).price) == "3.00"
    assert services.catalogue_add_missing_products(catalogue=catalogue) == 0
