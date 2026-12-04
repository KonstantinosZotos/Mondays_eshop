import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings

from apps.catalog.models import CatalogueStore, Product
from apps.catalog.selectors import store_menu
from apps.stores.models import Store

pytestmark = pytest.mark.django_db


@override_settings(DEBUG=True)
def test_demo_menu_loads_once_and_every_store_sells_it():
    call_command("load_initial_stores")

    call_command("seed_demo_menu")
    call_command("seed_demo_menu")  # second run does nothing

    assert Product.objects.filter(sku__startswith="DEMO-").count() == 11
    assert CatalogueStore.objects.count() == Store.objects.count() == 3
    menu = store_menu(store=Store.objects.get(slug="mondays-kallithea"))
    assert menu.product(Product.objects.get(sku="DEMO-001").pk).price == 3


def test_demo_menu_refuses_to_run_outside_development():
    with pytest.raises(CommandError):
        call_command("seed_demo_menu")
