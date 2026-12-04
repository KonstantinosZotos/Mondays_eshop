"""
Public store endpoints: visitors choose a store before logging in, so none of
these require login. Store names come back in the request's language
(Accept-Language header: el or en).
"""

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from . import selectors
from .serializers import (
    DeliveryCheckSerializer,
    LocationQuerySerializer,
    StoreSerializer,
    StoreWithDistanceSerializer,
)

LOCATION_PARAMETERS = [
    OpenApiParameter("lat", float, required=True, description="Latitude, e.g. 37.9757"),
    OpenApiParameter("lng", float, required=True, description="Longitude, e.g. 23.7339"),
]


def _location(request: Request) -> tuple[float, float]:
    query = LocationQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    return query.validated_data["lat"], query.validated_data["lng"]


class StoreListView(APIView):
    """All active stores."""

    permission_classes = [AllowAny]

    @extend_schema(responses=StoreSerializer(many=True))
    def get(self, request: Request) -> Response:
        return Response(StoreSerializer(selectors.store_list(), many=True).data)


class StoreDetailView(APIView):
    """One store, by its slug."""

    permission_classes = [AllowAny]

    @extend_schema(responses=StoreSerializer)
    def get(self, request: Request, slug: str) -> Response:
        return Response(StoreSerializer(selectors.store_get(slug=slug)).data)


class StoreNearbyView(APIView):
    """Stores ordered by distance from a location, closest first (see offers_pickup)."""

    permission_classes = [AllowAny]

    @extend_schema(parameters=LOCATION_PARAMETERS, responses=StoreWithDistanceSerializer(many=True))
    def get(self, request: Request) -> Response:
        latitude, longitude = _location(request)
        stores = selectors.stores_nearby(latitude=latitude, longitude=longitude)
        return Response(StoreWithDistanceSerializer(stores, many=True).data)


class StoreDeliveryCheckView(APIView):
    """
    Which store delivers to a location. `store` is set but `delivers` is false
    when the area's store has switched delivery off for now.
    """

    permission_classes = [AllowAny]

    @extend_schema(parameters=LOCATION_PARAMETERS, responses=DeliveryCheckSerializer)
    def get(self, request: Request) -> Response:
        latitude, longitude = _location(request)
        store = selectors.store_delivering_to(latitude=latitude, longitude=longitude)
        return Response(
            {
                "delivers": store is not None and store.offers_delivery,
                "store": StoreWithDistanceSerializer(store).data if store else None,
            }
        )
