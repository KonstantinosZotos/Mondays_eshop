"""Small helpers that create test data with sensible defaults."""

from datetime import time

from django.contrib.gis.geos import Point

from apps.stores import services
from apps.stores.models import DeliveryZone, OpeningHours, Store

# Two real-world reference points in Athens.
SYNTAGMA = (37.9757, 23.7339)
PIRAEUS_PORT = (37.9420, 23.6465)


def make_store(
    *,
    slug: str = "test-store",
    latitude: float = SYNTAGMA[0],
    longitude: float = SYNTAGMA[1],
    open_every_day: tuple[time, time] | None = (time(0, 0), time(23, 59)),
    **fields,
) -> Store:
    store = Store.objects.create(
        slug=slug,
        name_el=fields.pop("name_el", f"Κατάστημα {slug}"),
        name_en=fields.pop("name_en", f"Store {slug}"),
        address=fields.pop("address", "Test address 1"),
        location=Point(longitude, latitude, srid=4326),
        **fields,
    )
    if open_every_day:
        opens, closes = open_every_day
        OpeningHours.objects.bulk_create(
            OpeningHours(store=store, weekday=day, opens_at=opens, closes_at=closes)
            for day in range(7)
        )
    return store


def make_zone(store: Store, *, radius_m: float = 2000, **fields) -> DeliveryZone:
    zone = services.delivery_zone_create_radius(store=store, radius_m=radius_m, name="zone")
    for field, value in fields.items():
        setattr(zone, field, value)
    zone.save()
    return zone
