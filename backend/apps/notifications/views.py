"""The mobile app registers its push token here after login, and removes it at logout."""

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PushDevice
from .serializers import PushDeviceInputSerializer, PushDeviceRemoveSerializer


class PushDeviceView(APIView):
    @extend_schema(request=PushDeviceInputSerializer, responses={204: None})
    def post(self, request: Request) -> Response:
        """This phone gets the logged-in customer's order notifications."""
        data = PushDeviceInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        # A phone belongs to whoever logged in on it last.
        PushDevice.objects.update_or_create(
            token=data.validated_data["token"],
            defaults={"user": request.user, "platform": data.validated_data["platform"]},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class PushDeviceRemoveView(APIView):
    @extend_schema(request=PushDeviceRemoveSerializer, responses={204: None})
    def post(self, request: Request) -> Response:
        """No more notifications on this phone (logout)."""
        data = PushDeviceRemoveSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        PushDevice.objects.filter(token=data.validated_data["token"], user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
