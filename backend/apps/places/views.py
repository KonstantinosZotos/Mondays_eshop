"""
Address search for the mobile app (see client.py). Only for logged-in
customers, who need an account to order in the app anyway, and limited per
customer (the "places" throttle), since every search costs money.
"""

import re

from django.utils.translation import get_language
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import client
from .serializers import (
    DetailQuerySerializer,
    PlaceSerializer,
    SuggestionSerializer,
    SuggestionsQuerySerializer,
)

MIN_LENGTH = 3  # fewer letters match half of Greece: no call to Google
PLACE_ID = re.compile(r"^[A-Za-z0-9_-]{10,300}$")


def _language() -> str:
    return "en" if (get_language() or "el").startswith("en") else "el"


def _failed(error: client.PlacesError) -> Response:
    if isinstance(error, client.PlacesUnavailable):
        return Response(
            {"detail": "Address search isn't available."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    return Response({"detail": str(error)}, status=status.HTTP_502_BAD_GATEWAY)


class PlaceSuggestionsView(APIView):
    """Addresses matching what the customer typed (Greece, Athens first)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "places"

    @extend_schema(
        parameters=[SuggestionsQuerySerializer], responses=SuggestionSerializer(many=True)
    )
    def get(self, request: Request) -> Response:
        query = SuggestionsQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        text = query.validated_data["q"].strip()
        if len(text) < MIN_LENGTH:
            return Response([])
        try:
            suggestions = client.suggest(
                text, session=query.validated_data["session"], language=_language()
            )
        except client.PlacesError as error:
            return _failed(error)
        return Response(SuggestionSerializer(suggestions, many=True).data)


class PlaceDetailView(APIView):
    """The picked address: its point and parts (street, number, city, postal code)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "places"

    @extend_schema(
        parameters=[
            DetailQuerySerializer,
            OpenApiParameter("place_id", str, OpenApiParameter.PATH),
        ],
        responses=PlaceSerializer,
    )
    def get(self, request: Request, place_id: str) -> Response:
        if not PLACE_ID.match(place_id):
            raise NotFound()
        query = DetailQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        try:
            found = client.place(
                place_id, session=query.validated_data["session"], language=_language()
            )
        except client.PlacesError as error:
            return _failed(error)
        return Response(PlaceSerializer(found).data)
