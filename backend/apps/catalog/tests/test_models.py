"""Rules enforced on the data itself (admin shows these as form errors)."""

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError

from apps.catalog.models import Modifier, ModifierChildGroup, ModifierGroup
from apps.catalog.tests.factories import make_group, nest

pytestmark = pytest.mark.django_db


@pytest.fixture
def extras_with_syrup():
    extras = make_group("Extras", options=[("Syrup", "0.30")])
    flavour = make_group("Flavour", options=[("Caramel", "0")])
    nest(Modifier.objects.get(name_en="Syrup"), flavour)
    return extras, flavour


def test_nesting_is_limited_to_one_level(extras_with_syrup):
    _, flavour = extras_with_syrup
    toppings = make_group("Toppings", options=[("Cream", "0")])

    # Caramel is already nested, so it can't open another group.
    deeper = ModifierChildGroup(
        modifier=Modifier.objects.get(name_en="Caramel"), child_group=toppings
    )
    with pytest.raises(ValidationError):
        deeper.full_clean()


def test_a_group_whose_options_open_groups_cant_be_nested(extras_with_syrup):
    extras, _ = extras_with_syrup
    make_group("Milk", options=[("Oat", "0.40")])

    link = ModifierChildGroup(modifier=Modifier.objects.get(name_en="Oat"), child_group=extras)
    with pytest.raises(ValidationError):
        link.full_clean()


def test_a_modifier_cant_open_its_own_group():
    milk = make_group("Milk", options=[("Oat", "0.40")])

    with pytest.raises(ValidationError):
        ModifierChildGroup(modifier=milk.modifiers.get(), child_group=milk).full_clean()


@pytest.mark.parametrize(("min_choices", "max_choices"), [(0, 0), (3, 2)])
def test_group_choice_limits_are_enforced_by_the_database(min_choices, max_choices):
    with pytest.raises(IntegrityError):
        ModifierGroup.objects.create(
            internal_name="Bad", name_el="Bad", min_choices=min_choices, max_choices=max_choices
        )
