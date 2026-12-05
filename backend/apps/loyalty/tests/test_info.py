"""The public description of the schemes, used by the marketing site."""

import pytest
from django.urls import reverse

from apps.catalog.tests.factories import make_category
from apps.loyalty.models import PointsProgram, PointsRule, StampCardProgram

pytestmark = pytest.mark.django_db


def test_anyone_can_read_how_points_and_stamp_cards_work(api_client):
    program = PointsProgram.objects.get()  # created by a migration
    PointsProgram.objects.update(is_active=True, reward_points=70, reward_value="2.00")
    PointsRule.objects.create(program=program, name_el="Κάθε καφές", points_per_item=10)
    coffee = make_category(slug="kafes", name_el="Καφέδες")
    card = StampCardProgram.objects.create(
        name_el="Κάρτα Monday's", is_active=True, stamps_required=6
    )
    card.earn_categories.add(coffee)
    card.reward_categories.add(coffee)
    StampCardProgram.objects.create(name_el="Παλιά κάρτα", is_active=False, stamps_required=10)

    body = api_client.get(reverse("loyalty:program"), HTTP_ACCEPT_LANGUAGE="el").json()

    assert (body["program"]["reward_points"], body["program"]["reward_value"]) == (70, "2.00")
    assert body["program"]["item_rules"] == [{"name": "Κάθε καφές", "points_per_item": 10}]
    assert body["stamp_cards"] == [
        {
            "name": "Κάρτα Monday's",
            "stamps_required": 6,
            "stamps_per_item": 1,
            "earn_with": ["Καφέδες"],
            "rewards": ["Καφέδες"],
        }
    ]


def test_nothing_active_means_nothing_to_show(api_client):
    PointsProgram.objects.update(is_active=False)

    body = api_client.get(reverse("loyalty:program")).json()

    assert body == {"program": None, "stamp_cards": []}
