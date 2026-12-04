"""Geographic queries: zones, delivery check, nearest stores."""

import pytest
from django.contrib.gis.geos import Point

from apps.stores import selectors, services
from apps.stores.tests.factories import PIRAEUS_PORT, SYNTAGMA, make_store, make_zone

pytestmark = pytest.mark.django_db


def point_north_of(latitude: float, longitude: float, metres: float) -> tuple[float, float]:
    """A point `metres` due north (one degree of latitude is about 111.2 km)."""
    return latitude + metres / 111_195, longitude


def test_circle_zone_has_the_right_radius_in_metres():
    centre = Point(SYNTAGMA[1], SYNTAGMA[0], srid=4326)

    circle = services.circle_around(centre, 4000)

    inside = point_north_of(*SYNTAGMA, 3900)
    outside = point_north_of(*SYNTAGMA, 4100)
    assert circle.contains(Point(inside[1], inside[0], srid=4326))
    assert not circle.contains(Point(outside[1], outside[0], srid=4326))


def test_delivery_check_finds_store_whose_zone_contains_the_address():
    store = make_store(slug="syntagma")
    make_zone(store, radius_m=2000)

    found = selectors.store_delivering_to(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1] + 0.01)

    assert found == store


def test_delivery_check_returns_none_outside_every_zone():
    make_zone(make_store(slug="syntagma"), radius_m=2000)

    assert (
        selectors.store_delivering_to(latitude=PIRAEUS_PORT[0], longitude=PIRAEUS_PORT[1]) is None
    )


def test_overlapping_zones_choose_the_closest_store():
    far = make_store(slug="far", latitude=SYNTAGMA[0] + 0.02, longitude=SYNTAGMA[1])
    near = make_store(slug="near", latitude=SYNTAGMA[0] + 0.005, longitude=SYNTAGMA[1])
    make_zone(far, radius_m=5000)
    make_zone(near, radius_m=5000)

    assert selectors.store_delivering_to(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1]) == near


@pytest.mark.parametrize(
    "change",
    [
        {"zone": {"is_active": False}},
        {"store": {"is_active": False}},
    ],
)
def test_delivery_check_ignores_inactive_zones_and_stores(change):
    store = make_store(slug="syntagma", **change.get("store", {}))
    make_zone(store, **change.get("zone", {}))

    assert selectors.store_delivering_to(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1]) is None


def test_delivery_check_still_finds_the_store_when_its_delivery_is_off():
    """So the customer hears "delivery is closed", not "we don't deliver here"."""
    store = make_store(slug="syntagma", offers_delivery=False)
    make_zone(store)

    assert selectors.store_delivering_to(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1]) == store


def test_overlapping_zones_prefer_a_store_with_delivery_on():
    near = make_store(slug="near", latitude=SYNTAGMA[0] + 0.005, longitude=SYNTAGMA[1])
    far = make_store(slug="far", latitude=SYNTAGMA[0] + 0.02, longitude=SYNTAGMA[1])
    make_zone(near, radius_m=5000)
    make_zone(far, radius_m=5000)
    services.store_set_fulfilment(store=near, delivery=False)

    assert selectors.store_delivering_to(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1]) == far


def test_nearby_orders_stores_by_distance_including_closed_pickup():
    make_store(slug="far", latitude=SYNTAGMA[0] + 0.05, longitude=SYNTAGMA[1])
    make_store(slug="near", latitude=SYNTAGMA[0] + 0.01, longitude=SYNTAGMA[1])
    make_store(slug="no-pickup", latitude=SYNTAGMA[0], longitude=SYNTAGMA[1], offers_pickup=False)

    stores = list(selectors.stores_nearby(latitude=SYNTAGMA[0], longitude=SYNTAGMA[1]))

    # Shown greyed out on the site, so customers know why they can't pick it.
    assert [store.slug for store in stores] == ["no-pickup", "near", "far"]
    stores = stores[1:]
    assert 1050 < stores[0].distance.m < 1150  # 0.01 degrees of latitude is about 1.1 km
