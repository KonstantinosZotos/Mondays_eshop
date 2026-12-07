"""
Actions that change data in the stores module: creating delivery zones from a
radius or from a map file (GeoJSON, KML, KMZ).
"""

import tempfile
import zipfile
from datetime import timedelta
from pathlib import Path

from django.contrib.gis.gdal import DataSource, GDALException, OGRGeometry
from django.contrib.gis.geos import MultiPolygon, Point, Polygon
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from .hours import end_of_business_day
from .models import DeliveryZone, Store

WGS84 = 4326  # GPS coordinates (degrees)
GREEK_GRID = 2100  # Greek national coordinate system (metres), accurate in Greece

SUPPORTED_ZONE_FILES = (".geojson", ".json", ".kml", ".kmz")


# --- Zones from a radius --------------------------------------------------------------


# --- Pausing online orders --------------------------------------------------------------


def store_pause(*, store: Store, minutes: int | None = None) -> Store:
    """
    Stop taking online orders for `minutes`, or until the store's working day
    ends (None). Ending at closing time means a forgotten pause can never carry
    over to the next day.
    """
    now = timezone.now()
    if minutes is None:
        until = end_of_business_day(now, store.opening_hours.all(), store.special_hours.all())
    elif 1 <= minutes <= 240:
        until = now + timedelta(minutes=minutes)
    else:
        raise ValidationError(_("Pause for 1 to 240 minutes."))
    store.paused_until = until
    store.save(update_fields=["paused_until", "updated_at"])
    return store


def store_resume(*, store: Store) -> Store:
    store.paused_until = None
    store.save(update_fields=["paused_until", "updated_at"])
    return store


# --- Switching pickup or delivery off ----------------------------------------------------


def store_set_fulfilment(
    *, store: Store, pickup: bool | None = None, delivery: bool | None = None
) -> Store:
    """
    Open or close pickup and/or delivery (None = leave as it is). Unlike a
    pause, a closed option stays closed until someone opens it again. Orders
    already placed are not affected.
    """
    changed = []
    if pickup is not None:
        store.offers_pickup = pickup
        changed.append("offers_pickup")
    if delivery is not None:
        store.offers_delivery = delivery
        changed.append("offers_delivery")
    if changed:
        store.save(update_fields=[*changed, "updated_at"])
    return store


def store_set_auto_accept(*, store: Store, enabled: bool) -> Store:
    """Accept new orders by themselves, with the default pickup/delivery time (or stop)."""
    store.auto_accept = enabled
    store.save(update_fields=["auto_accept", "updated_at"])
    return store


# --- Delivery zones ----------------------------------------------------------------------


def circle_around(point: Point, radius_m: float) -> MultiPolygon:
    """
    A circle-shaped area of `radius_m` metres around a point.

    The buffer is drawn in a coordinate system measured in metres (the Greek
    grid) and converted back to GPS degrees. Drawing it directly in degrees
    would give an oval: at Athens' latitude, one degree of longitude is about
    88 km but one degree of latitude about 111 km.
    """
    in_metres = point.transform(GREEK_GRID, clone=True)
    circle = in_metres.buffer(radius_m, quadsegs=16)
    circle.transform(WGS84)
    return MultiPolygon(circle, srid=WGS84)


def delivery_zone_create_radius(*, store: Store, radius_m: float, name: str) -> DeliveryZone:
    return DeliveryZone.objects.create(
        store=store, name=name, area=circle_around(store.location, radius_m)
    )


# --- Zones from a file ----------------------------------------------------------------


@transaction.atomic
def delivery_zones_import(
    *, store: Store, file: UploadedFile, replace_existing: bool = False
) -> list[DeliveryZone]:
    """
    Create one delivery zone per polygon found in a GeoJSON, KML or KMZ file
    (e.g. exported from Google My Maps). Raises ValidationError if the file
    can't be read or contains no polygons.
    """
    areas = _read_polygons(file)
    if not areas:
        raise ValidationError(_("The file contains no polygons."))

    if replace_existing:
        store.delivery_zones.all().delete()
    return [DeliveryZone.objects.create(store=store, name=name, area=area) for name, area in areas]


def _read_polygons(file: UploadedFile) -> list[tuple[str, MultiPolygon]]:
    suffix = Path(file.name).suffix.lower()
    if suffix not in SUPPORTED_ZONE_FILES:
        raise ValidationError(
            _("Unsupported file type. Use one of: %(types)s")
            % {"types": ", ".join(SUPPORTED_ZONE_FILES)}
        )

    # GDAL (the map-file library) reads from disk, so save the upload first.
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / f"zones{suffix}"
        path.write_bytes(file.read())
        if suffix == ".kmz":  # a KMZ is a zipped KML
            path = _extract_kml(path)
        try:
            source = DataSource(str(path))
        except GDALException as error:
            raise ValidationError(_("The file could not be read as a map file.")) from error

        areas = []
        for layer in source:
            for feature in layer:
                area = _to_multipolygon(feature.geom)
                if area is not None:
                    name = _feature_name(feature) or _("Zone %(number)s") % {
                        "number": len(areas) + 1
                    }
                    areas.append((name, area))
        return areas


def _extract_kml(kmz_path: Path) -> Path:
    try:
        with zipfile.ZipFile(kmz_path) as archive:
            kml_names = [name for name in archive.namelist() if name.lower().endswith(".kml")]
            if not kml_names:
                raise ValidationError(_("The KMZ file contains no KML file."))
            return Path(archive.extract(kml_names[0], kmz_path.parent))
    except zipfile.BadZipFile as error:
        raise ValidationError(_("The KMZ file is damaged.")) from error


def _to_multipolygon(geometry: OGRGeometry) -> MultiPolygon | None:
    """Convert a file geometry to a 2D GPS MultiPolygon; None if it isn't an area."""
    geometry.set_3d(False)  # KML stores a height for every point; drop it
    if geometry.srs is not None:
        geometry.transform(WGS84)
    shape = geometry.geos
    shape.srid = WGS84
    if isinstance(shape, Polygon):
        return MultiPolygon(shape, srid=WGS84)
    if isinstance(shape, MultiPolygon):
        return shape
    return None  # points and lines (e.g. a store marker) are skipped


def _feature_name(feature) -> str:
    for field in ("Name", "name", "NAME"):
        if field in feature.fields:
            value = feature.get(field)
            if value:
                return str(value)[:100]
    return ""
