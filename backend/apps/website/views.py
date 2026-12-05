"""Public content for the marketing site (read while the site is built)."""

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import GalleryPhoto
from .serializers import GalleryPhotoSerializer


class GalleryView(APIView):
    """The gallery's photos, in HQ's order. Descriptions in the request's language."""

    permission_classes = [AllowAny]

    @extend_schema(responses=GalleryPhotoSerializer(many=True))
    def get(self, request: Request) -> Response:
        photos = GalleryPhoto.objects.filter(is_active=True)
        return Response(
            GalleryPhotoSerializer(photos, many=True, context={"request": request}).data
        )
