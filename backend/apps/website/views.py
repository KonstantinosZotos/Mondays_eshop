"""
Public endpoints for the marketing site: content read while the site is
built, and the forms visitors send.
"""

from django.utils.translation import get_language
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import services
from .models import FeaturedProduct, GalleryPhoto
from .serializers import FeaturedSerializer, GalleryPhotoSerializer, InquirySerializer


class GalleryView(APIView):
    """The gallery's photos, in HQ's order. Descriptions in the request's language."""

    permission_classes = [AllowAny]

    @extend_schema(responses=GalleryPhotoSerializer(many=True))
    def get(self, request: Request) -> Response:
        photos = GalleryPhoto.objects.filter(is_active=True)
        return Response(
            GalleryPhotoSerializer(photos, many=True, context={"request": request}).data
        )


class FeaturedView(APIView):
    """The home page's favourites, as chosen in admin. Prices come from the menus."""

    permission_classes = [AllowAny]

    @extend_schema(responses=FeaturedSerializer)
    def get(self, request: Request) -> Response:
        ids = FeaturedProduct.objects.filter(product__is_active=True).values_list(
            "product_id", flat=True
        )
        return Response(FeaturedSerializer({"products": list(ids)}).data)


class InquiryView(APIView):
    """
    A message from the contact or franchise form. Anyone may send one, so:
    - no login, and so no CSRF token: there is no account to protect
    - at most a few per hour from one address (`inquiries` in the settings)
    - messages with the robot trap filled are answered as if saved, and dropped
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "inquiries"

    @extend_schema(request=InquirySerializer, responses={201: None})
    def post(self, request: Request) -> Response:
        serializer = InquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data
        if not fields.pop("website", ""):
            services.inquiry_create(language=get_language() or "el", **fields)
        return Response(status=status.HTTP_201_CREATED)
