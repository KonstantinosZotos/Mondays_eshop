"""
Read-only queries of the stores module.

Geographic questions ("which zone contains this address?", "which store is
closest?") are answered by PostGIS inside the database, in one query, instead
of loading every store into Python.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.db import models
from django.db.models import Prefetch, QuerySet
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.accounts.models import User

from . import hours
from .models import DeliveryZone, SpecialHours, Store


class StoreState(models.TextChoices):
    OPEN = "open", _("Open")  # open and taking online orders
    PAUSED = "paused", _("Paused")  # open, but online orders are switched off for now
    CLOSED = "closed", _("Closed")


@dataclass(frozen=True)
class StoreStatus:
    state: str
    next_opening_at: datetime | None  # set when closed

    @property
    def can_order(self) -> bool:
        return self.state == StoreState.OPEN


# --- Store lists ------------------------------------------------------------------


def store_list() -> QuerySet[Store]:
    """Active stores, with the opening hours needed to calculate their status."""
    return _with_hours(Store.objects.filter(is_active=True))


def store_get(*, slug: str, with_hours: bool = True) -> Store:
    """An active store (404 if missing). Skip the hours when the status isn't needed."""
    stores = store_list() if with_hours else Store.objects.filter(is_active=True)
    return get_object_or_404(stores, slug=slug)


def stores_nearby(*, latitude: float, longitude: float) -> QuerySet[Store]:
    """
    Active stores, closest first. Each has a `distance` (use .m for metres).
    Stores with pickup switched off are included, so customers see them as
    closed instead of wondering where their store went.
    """
    point = _point(latitude, longitude)
    return store_list().annotate(distance=Distance("location", point)).order_by("distance")


def store_delivering_to(*, latitude: float, longitude: float) -> Store | None:
    """
    The store whose delivery area contains this location, or None.

    The store is returned even when its delivery is switched off right now
    (check `offers_delivery`), so the customer can be told "delivery is closed"
    rather than "we don't deliver here". Zones shouldn't overlap, but if
    several stores match, one with delivery on wins, then the closest.
    """
    point = _point(latitude, longitude)
    zones_containing_point = DeliveryZone.objects.filter(is_active=True, area__contains=point)
    return (
        store_list()
        .filter(pk__in=zones_containing_point.values("store_id"))
        .annotate(distance=Distance("location", point))
        .order_by("-offers_delivery", "distance")
        .first()
    )


def store_delivers_to(*, store: Store, latitude: float, longitude: float) -> bool:
    """Whether one of this store's active zones contains the location (checked at checkout)."""
    return store.delivery_zones.filter(
        is_active=True, area__contains=_point(latitude, longitude)
    ).exists()


# --- Status -------------------------------------------------------------------------


def store_status(store: Store, *, at: datetime | None = None) -> StoreStatus:
    """
    Whether the store is open, paused or closed at a moment (default: now).
    Paused: online orders are off (a timed pause, or pickup and delivery both
    switched off) though the store itself is open.

    Uses the store's prefetched hours (see _with_hours), so calling this for
    every store in a list causes no extra queries.
    """
    at = at or timezone.now()
    weekly = store.opening_hours.all()
    special = store.special_hours.all()

    if not hours.is_open_at(at, weekly, special):
        return StoreStatus(StoreState.CLOSED, hours.next_opening(at, weekly, special))
    if store.is_paused(at) or not (store.offers_pickup or store.offers_delivery):
        # Pickup and delivery both switched off: open, but no online orders.
        return StoreStatus(StoreState.PAUSED, None)
    return StoreStatus(StoreState.OPEN, None)


# --- Permissions --------------------------------------------------------------------


def user_can_manage_store(*, user: User, store: Store) -> bool:
    """HQ admins manage every store; staff only the stores they belong to."""
    if not user.is_authenticated:
        return False
    if user.is_staff:
        return True
    return store.memberships.filter(user=user).exists()


# --- Helpers ------------------------------------------------------------------------


def _with_hours(queryset: QuerySet[Store]) -> QuerySet[Store]:
    """
    Load opening hours for all stores in 2 extra queries in total, instead of
    2 queries per store (the "N+1 queries" problem). Special hours are limited
    to the dates the status calculation can need: yesterday to a week ahead.
    """
    today = timezone.localdate()
    nearby_special_hours = SpecialHours.objects.filter(
        date__range=(today - timedelta(days=1), today + timedelta(days=8))
    )
    return queryset.prefetch_related(
        "opening_hours", Prefetch("special_hours", queryset=nearby_special_hours)
    )


def _point(latitude: float, longitude: float) -> Point:
    return Point(longitude, latitude, srid=4326)  # (x, y) = (longitude, latitude)
