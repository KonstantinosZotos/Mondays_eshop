"""
price_line(): where money is calculated, so every rule has a test.

Each test builds the Freddo Espresso example, loads the store's menu and
prices a line against it.
"""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.catalog import services
from apps.catalog.models import CatalogueModifierPrice
from apps.catalog.pricing import ModifierChoice, price_line
from apps.catalog.selectors import store_menu
from apps.catalog.tests.factories import make_freddo
from apps.stores.tests.factories import make_store

pytestmark = pytest.mark.django_db


@pytest.fixture
def freddo():
    return make_freddo(make_store())


def price(freddo, *choices, quantity=1):
    menu = store_menu(store=freddo.store)
    return price_line(menu=menu, product_id=freddo.product.pk, choices=choices, quantity=quantity)


def pick(freddo, name, *children):
    return ModifierChoice(freddo.option(name).pk, children)


def error_code(freddo, *choices, **kwargs) -> str:
    with pytest.raises(ValidationError) as error:
        price(freddo, *choices, **kwargs)
    return error.value.code


# --- Prices ------------------------------------------------------------------------


def test_base_price_with_required_choice(freddo):
    line = price(freddo, pick(freddo, "Medium"))

    assert line.unit_price == Decimal("3.00")
    assert line.sku == "FREDDO"
    assert line.vat_rate == 13


def test_modifiers_and_nested_modifiers_are_added(freddo):
    line = price(
        freddo,
        pick(freddo, "Medium"),
        pick(freddo, "Oat milk"),
        pick(freddo, "Extra shot"),
        pick(freddo, "Syrup", pick(freddo, "Caramel")),
        quantity=2,
    )

    # 3.00 + 0.40 oat + 0.50 shot + 0.30 syrup + 0.00 caramel = 4.20, times 2
    assert line.unit_price == Decimal("4.20")
    assert line.total == Decimal("8.40")
    syrup = line.modifiers[-1]
    assert [child.name for child in syrup.children] == ["Caramel"]


def test_catalogue_can_override_a_modifier_price(freddo):
    CatalogueModifierPrice.objects.create(
        catalogue=freddo.catalogue, modifier=freddo.option("Oat milk"), price=Decimal("0.60")
    )

    line = price(freddo, pick(freddo, "Medium"), pick(freddo, "Oat milk"))

    assert line.unit_price == Decimal("3.60")


# --- Rules -------------------------------------------------------------------------


def test_required_group_must_be_chosen(freddo):
    assert error_code(freddo) == "too_few_choices"


def test_pick_one_group_rejects_two(freddo):
    assert error_code(freddo, pick(freddo, "Medium"), pick(freddo, "Sweet")) == "too_many_choices"


def test_required_nested_group_must_be_chosen(freddo):
    assert error_code(freddo, pick(freddo, "Medium"), pick(freddo, "Syrup")) == "too_few_choices"


def test_nested_option_without_its_parent_is_rejected(freddo):
    # Caramel is only valid inside Syrup, not at the top level.
    assert error_code(freddo, pick(freddo, "Medium"), pick(freddo, "Caramel")) == "invalid_modifier"


def test_option_of_another_product_is_rejected(freddo):
    assert error_code(freddo, pick(freddo, "Medium"), ModifierChoice(999_999)) == "invalid_modifier"


def test_same_option_twice_is_rejected(freddo):
    choice = pick(freddo, "Extra shot")
    assert error_code(freddo, pick(freddo, "Medium"), choice, choice) == "duplicate_modifier"


@pytest.mark.parametrize("quantity", [0, -1, 100])
def test_quantity_limits(freddo, quantity):
    assert error_code(freddo, pick(freddo, "Medium"), quantity=quantity) == "invalid_quantity"


# --- Availability ------------------------------------------------------------------


def test_out_of_stock_modifier_is_rejected(freddo):
    services.modifier_mark_unavailable(store=freddo.store, modifier=freddo.option("Oat milk"))

    code = error_code(freddo, pick(freddo, "Medium"), pick(freddo, "Oat milk"))

    assert code == "modifier_unavailable"


def test_out_of_stock_product_is_rejected(freddo):
    services.product_mark_unavailable(store=freddo.store, product=freddo.product)

    assert error_code(freddo, pick(freddo, "Medium")) == "product_unavailable"


def test_product_comes_back_when_the_time_has_passed(freddo):
    services.product_mark_unavailable(
        store=freddo.store, product=freddo.product, until=timezone.now() + timedelta(hours=1)
    )
    menu_later = store_menu(store=freddo.store, at=timezone.now() + timedelta(hours=2))

    line = price_line(
        menu=menu_later, product_id=freddo.product.pk, choices=[pick(freddo, "Medium")]
    )

    assert line.unit_price == Decimal("3.00")


def test_product_in_another_store_only_is_not_on_this_menu(freddo):
    other_store = make_store(slug="other")  # has no catalogue

    menu = store_menu(store=other_store)

    with pytest.raises(ValidationError) as error:
        price_line(menu=menu, product_id=freddo.product.pk, choices=[pick(freddo, "Medium")])
    assert error.value.code == "not_on_menu"
