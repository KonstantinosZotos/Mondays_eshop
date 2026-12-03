"""Importing delivery zones from map files (GeoJSON, KML, KMZ)."""

import io
import json
import zipfile

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.stores import services
from apps.stores.models import DeliveryZone
from apps.stores.tests.factories import make_store, make_zone

pytestmark = pytest.mark.django_db

SQUARE = [[23.72, 37.97], [23.74, 37.97], [23.74, 37.98], [23.72, 37.98], [23.72, 37.97]]

GEOJSON = json.dumps(
    {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Centre"},
                "geometry": {"type": "Polygon", "coordinates": [SQUARE]},
            },
            {  # a store marker: not an area, must be skipped
                "type": "Feature",
                "properties": {"name": "Store"},
                "geometry": {"type": "Point", "coordinates": [23.73, 37.975]},
            },
        ],
    }
)

# What Google My Maps exports: coordinates include a height (",0").
KML = f"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
  <Placemark><name>Kallithea</name><Polygon><outerBoundaryIs><LinearRing>
    <coordinates>{" ".join(f"{x},{y},0" for x, y in SQUARE)}</coordinates>
  </LinearRing></outerBoundaryIs></Polygon></Placemark>
</Document></kml>"""


def upload(name: str, content: str | bytes) -> SimpleUploadedFile:
    data = content.encode() if isinstance(content, str) else content
    return SimpleUploadedFile(name, data)


def test_import_geojson_creates_one_zone_per_polygon():
    store = make_store()

    zones = services.delivery_zones_import(store=store, file=upload("zones.geojson", GEOJSON))

    assert [zone.name for zone in zones] == ["Centre"]
    assert zones[0].area.srid == 4326


def test_import_kml_from_google_my_maps():
    store = make_store()

    zones = services.delivery_zones_import(store=store, file=upload("map.kml", KML))

    assert [zone.name for zone in zones] == ["Kallithea"]
    assert not zones[0].area.hasz  # height dropped


def test_import_kmz():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("doc.kml", KML)

    zones = services.delivery_zones_import(
        store=make_store(), file=upload("map.kmz", buffer.getvalue())
    )

    assert len(zones) == 1


def test_replace_existing_deletes_old_zones():
    store = make_store()
    old = make_zone(store)

    services.delivery_zones_import(
        store=store, file=upload("zones.geojson", GEOJSON), replace_existing=True
    )

    assert not DeliveryZone.objects.filter(pk=old.pk).exists()
    assert store.delivery_zones.count() == 1


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("zones.txt", "hello"),  # unsupported type
        ("zones.geojson", "not json at all"),  # unreadable
        ("zones.kmz", b"not a zip"),  # damaged KMZ
        (  # readable, but no polygons
            "zones.geojson",
            json.dumps({"type": "FeatureCollection", "features": []}),
        ),
    ],
)
def test_bad_files_are_rejected_without_changes(name, content):
    store = make_store()
    existing = make_zone(store)

    with pytest.raises(ValidationError):
        services.delivery_zones_import(
            store=store, file=upload(name, content), replace_existing=True
        )

    assert DeliveryZone.objects.filter(pk=existing.pk).exists()
