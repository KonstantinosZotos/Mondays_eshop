"""A customer's orders: "My orders", the "your order" bubble, and ordering again."""

from datetime import timedelta
from uuid import uuid4

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.orders.tests.factories import make_order

pytestmark = pytest.mark.django_db

MINE = reverse("orders:mine")
RECENT = reverse("orders:recent")


def test_my_orders_lists_only_my_orders_newest_first(auth_client, user, django_user_model):
    someone_else = django_user_model.objects.create_user(email="other@example.com", password="x")
    older = make_order(user=user, placed_at=timezone.now() - timedelta(days=3))
    newer = make_order(user=user, status="completed")
    make_order(user=someone_else)
    make_order()  # a guest order, even with the same email, isn't listed

    body = auth_client.get(MINE).json()

    assert body["count"] == 2
    assert [o["public_id"] for o in body["results"]] == [str(newer.public_id), str(older.public_id)]
    assert body["results"][0]["item_names"] == ["1 × Φρέντο Εσπρέσο"]
    assert body["results"][0]["store_name"] == newer.store.name


def test_my_orders_come_10_per_page(auth_client, user, django_assert_max_num_queries):
    for _ in range(12):
        make_order(user=user)

    with django_assert_max_num_queries(6):  # session, user, count, orders, items
        first = auth_client.get(MINE).json()
    second = auth_client.get(MINE, {"page": 2}).json()

    assert (len(first["results"]), len(second["results"])) == (10, 2)


def test_my_orders_needs_login(api_client):
    assert api_client.get(MINE).status_code == 401


def test_recent_orders_by_tracking_id_for_guests(api_client):
    today = make_order()
    yesterday = make_order(placed_at=timezone.now() - timedelta(hours=25))
    make_order()  # not asked for

    response = api_client.get(RECENT, {"ids": [today.public_id, yesterday.public_id, uuid4()]})

    assert [o["public_id"] for o in response.json()] == [str(today.public_id)]


def test_recent_orders_include_my_orders_from_other_devices(auth_client, user):
    mine = make_order(user=user)
    asked_for = make_order()

    body = auth_client.get(RECENT, {"ids": [asked_for.public_id]}).json()

    assert {o["public_id"] for o in body} == {str(mine.public_id), str(asked_for.public_id)}


def test_recent_orders_rejects_bad_ids(api_client):
    assert api_client.get(RECENT, {"ids": ["not-a-uuid"]}).status_code == 400
    assert api_client.get(RECENT, {"ids": [uuid4() for _ in range(11)]}).status_code == 400


def test_order_items_carry_ids_for_ordering_again(api_client):
    order = make_order()
    item = order.items.get()
    option = item.modifiers.create(
        modifier=_modifier(), group_name="Ζάχαρη", modifier_name="Μέτρια", price="0.00"
    )

    body = api_client.get(reverse("orders:detail", args=[order.public_id])).json()

    assert body["items"][0]["product_id"] == item.product_id
    assert body["items"][0]["modifiers"][0]["modifier_id"] == option.modifier_id


def _modifier():
    from apps.catalog.models import Modifier, ModifierGroup

    group = ModifierGroup.objects.create(internal_name="sugar", name="Ζάχαρη")
    return Modifier.objects.create(group=group, name="Μέτρια", sku="SUGAR-M")
