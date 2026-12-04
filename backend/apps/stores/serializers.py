from datetime import datetime

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from . import selectors
from .models import OpeningHours, Store

# --- Input ---------------------------------------------------------------------------


class LocationQuerySerializer(serializers.Serializer):
    """?lat=...&lng=... in the query string."""

    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)


# --- Output --------------------------------------------------------------------------


class OpeningHoursSerializer(serializers.ModelSerializer):
    class Meta:
        model = OpeningHours
        fields = ["weekday", "opens_at", "closes_at"]
        read_only_fields = fields


class StoreSerializer(serializers.ModelSerializer):
    """
    A store as the ordering app sees it, including whether it can take orders
    right now. Pass {"now": <datetime>} in the context to calculate the status
    for a specific moment (all stores in one response use the same moment).
    """

    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    phone = serializers.CharField(read_only=True)
    status = serializers.SerializerMethodField()
    next_opening_at = serializers.SerializerMethodField()
    opening_hours = OpeningHoursSerializer(many=True, read_only=True)

    class Meta:
        model = Store
        fields = [
            "slug",
            "name",
            "address",
            "phone",
            "latitude",
            "longitude",
            "offers_pickup",
            "offers_delivery",
            "delivery_fee",
            "min_order_for_delivery",
            "status",
            "next_opening_at",
            "paused_until",
            "opening_hours",
        ]
        read_only_fields = fields  # output only: also marks them required in the API schema

    @extend_schema_field(OpenApiTypes.DOUBLE)
    def get_latitude(self, store: Store) -> float:
        return store.location.y

    @extend_schema_field(OpenApiTypes.DOUBLE)
    def get_longitude(self, store: Store) -> float:
        return store.location.x

    @extend_schema_field(serializers.ChoiceField(choices=selectors.StoreState.choices))
    def get_status(self, store: Store) -> str:
        return self._status(store).state

    def get_next_opening_at(self, store: Store) -> datetime | None:
        return self._status(store).next_opening_at

    def _status(self, store: Store) -> selectors.StoreStatus:
        # Calculated once per store, though two fields use it.
        cache = self.context.setdefault("_status_cache", {})
        if store.pk not in cache:
            now = self.context.setdefault("now", timezone.now())
            cache[store.pk] = selectors.store_status(store, at=now)
        return cache[store.pk]


class StoreWithDistanceSerializer(StoreSerializer):
    distance_m = serializers.SerializerMethodField(help_text="Distance in metres.")

    class Meta(StoreSerializer.Meta):
        fields = [*StoreSerializer.Meta.fields, "distance_m"]

    def get_distance_m(self, store: Store) -> int:
        return round(store.distance.m)


class DeliveryCheckSerializer(serializers.Serializer):
    delivers = serializers.BooleanField(help_text="False also when the store's delivery is off.")
    store = StoreWithDistanceSerializer(
        allow_null=True, help_text="The store of this area; null if no store covers it."
    )
