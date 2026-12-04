from datetime import date, datetime, time, timedelta

import pytest
import time_machine
from django.core.management import call_command
from django.urls import reverse

from apps.stores import selectors
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import SpecialHours, Store, StoreMembership
from apps.stores.tests.factories import PIRAEUS_PORT, SYNTAGMA, make_store, make_zone

pytestmark = pytest.mark.django_db

# Monday 7 December 2026, Athens time.
MONDAY_NOON = datetime(2026, 12, 7, 12, 0, tzinfo=STORE_TIMEZONE)
MONDAY_NIGHT = datetime(2026, 12, 7, 22, 0, tzinfo=STORE_TIMEZONE)


# --- Status --------------------------------------------------------------------------


@time_machine.travel(MONDAY_NOON)
def test_list_is_public_and_shows_open_status(api_client):
    make_store(slug="open", open_every_day=(time(7), time(21)))

    response = api_client.get(reverse("stores:list"))

    assert response.status_code == 200
    assert response.json()[0]["status"] == "open"
    assert response.json()[0]["next_opening_at"] is None


@time_machine.travel(MONDAY_NIGHT)
def test_closed_store_shows_next_opening(api_client):
    make_store(slug="closed", open_every_day=(time(7), time(21)))

    body = api_client.get(reverse("stores:detail", args=["closed"])).json()

    assert body["status"] == "closed"
    assert body["next_opening_at"] == "2026-12-08T07:00:00+02:00"


@time_machine.travel(MONDAY_NOON)
def test_paused_store(api_client):
    make_store(slug="busy", paused_until=MONDAY_NOON + timedelta(minutes=30))
    make_store(slug="pause-over", paused_until=MONDAY_NOON - timedelta(minutes=1))

    busy = api_client.get(reverse("stores:detail", args=["busy"])).json()
    assert (busy["status"], busy["paused_until"]) == ("paused", "2026-12-07T12:30:00+02:00")
    # A pause that has ended needs no clean-up: the store is open again.
    assert api_client.get(reverse("stores:detail", args=["pause-over"])).json()["status"] == "open"


@time_machine.travel(MONDAY_NOON)
def test_store_with_pickup_and_delivery_both_off_is_paused(api_client):
    make_store(slug="no-pickup", offers_pickup=False)
    make_store(slug="nothing", offers_pickup=False, offers_delivery=False)

    assert api_client.get(reverse("stores:detail", args=["no-pickup"])).json()["status"] == "open"
    nothing = api_client.get(reverse("stores:detail", args=["nothing"])).json()
    assert (nothing["status"], nothing["paused_until"]) == ("paused", None)


@time_machine.travel(MONDAY_NOON)
def test_special_closed_day_shows_closed(api_client):
    store = make_store(slug="holiday")
    SpecialHours.objects.create(store=store, date=date(2026, 12, 7), is_closed=True)

    assert api_client.get(reverse("stores:detail", args=["holiday"])).json()["status"] == "closed"


def test_inactive_store_is_hidden(api_client):
    make_store(slug="hidden", is_active=False)

    assert api_client.get(reverse("stores:list")).json() == []
    assert api_client.get(reverse("stores:detail", args=["hidden"])).status_code == 404


def test_name_follows_the_request_language(api_client):
    make_store(slug="s", name_el="Σύνταγμα", name_en="Syntagma")
    url = reverse("stores:detail", args=["s"])

    assert api_client.get(url, HTTP_ACCEPT_LANGUAGE="el").json()["name"] == "Σύνταγμα"
    assert api_client.get(url, HTTP_ACCEPT_LANGUAGE="en").json()["name"] == "Syntagma"


def test_list_uses_a_fixed_number_of_queries(api_client, django_assert_max_num_queries):
    for number in range(5):
        make_store(slug=f"store-{number}")

    # 1 for stores + 1 opening hours + 1 special hours, however many stores.
    with django_assert_max_num_queries(3):
        api_client.get(reverse("stores:list"))


# --- Location endpoints ------------------------------------------------------------


def test_delivery_check(api_client):
    store = make_store(slug="syntagma", delivery_fee="1.50")
    make_zone(store)

    inside = api_client.get(
        reverse("stores:delivery-check"), {"lat": SYNTAGMA[0], "lng": SYNTAGMA[1]}
    ).json()
    outside = api_client.get(
        reverse("stores:delivery-check"), {"lat": PIRAEUS_PORT[0], "lng": PIRAEUS_PORT[1]}
    ).json()

    assert inside["delivers"] is True
    assert inside["store"]["slug"] == "syntagma"
    assert inside["store"]["delivery_fee"] == "1.50"
    assert outside == {"delivers": False, "store": None}


def test_delivery_check_when_the_store_has_delivery_off(api_client):
    make_zone(make_store(slug="syntagma", offers_delivery=False))

    body = api_client.get(
        reverse("stores:delivery-check"), {"lat": SYNTAGMA[0], "lng": SYNTAGMA[1]}
    ).json()

    assert body["delivers"] is False
    assert (body["store"]["slug"], body["store"]["offers_delivery"]) == ("syntagma", False)


def test_nearby_returns_distance(api_client):
    make_store(slug="near", latitude=SYNTAGMA[0] + 0.01, longitude=SYNTAGMA[1])

    body = api_client.get(reverse("stores:nearby"), {"lat": SYNTAGMA[0], "lng": SYNTAGMA[1]}).json()

    assert body[0]["slug"] == "near"
    assert 1050 < body[0]["distance_m"] < 1150


@pytest.mark.parametrize("query", [{}, {"lat": 37.9}, {"lat": 200, "lng": 23.7}, {"lat": "x"}])
def test_location_endpoints_validate_coordinates(api_client, query):
    assert api_client.get(reverse("stores:nearby"), query).status_code == 400


# --- Permissions and setup ----------------------------------------------------------


def test_only_members_and_hq_can_manage_a_store(user, other_user):
    store = make_store()
    StoreMembership.objects.create(user=user, store=store)
    other_user.is_staff = True  # HQ admin
    other_user.save()
    customer = type(user).objects.create_user(email="customer@example.com", password="x")

    assert selectors.user_can_manage_store(user=user, store=store)
    assert selectors.user_can_manage_store(user=other_user, store=store)
    assert not selectors.user_can_manage_store(user=customer, store=store)


def test_load_initial_stores_is_safe_to_run_twice():
    call_command("load_initial_stores")
    Store.objects.filter(slug="mondays-kallithea").update(address="Edited in admin")

    call_command("load_initial_stores")

    assert Store.objects.count() == 3
    assert Store.objects.get(slug="mondays-kallithea").address == "Edited in admin"
    for store in Store.objects.all():
        assert store.opening_hours.count() == 7
        assert store.delivery_zones.count() == 1
