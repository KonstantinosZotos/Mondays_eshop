"""
HTTP endpoints of the accounts module.

Views stay thin: read the request, call a selector or service, return a
response. Login, signup, email verification and password reset are handled by
allauth under /_allauth/ (see config/urls.py), not here.

All endpoints here require a logged-in user (the project-wide default).
"""

from django.contrib.auth import logout
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from . import selectors, services
from .serializers import (
    AddressInputSerializer,
    AddressOutputSerializer,
    DeleteAccountInputSerializer,
    ProfileSerializer,
)

# --- Profile -----------------------------------------------------------------


class MeView(APIView):
    """The logged-in user's own profile."""

    @extend_schema(responses=ProfileSerializer)
    def get(self, request: Request) -> Response:
        return Response(ProfileSerializer(request.user).data)

    @extend_schema(request=ProfileSerializer, responses=ProfileSerializer)
    def patch(self, request: Request) -> Response:
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = services.user_update_profile(user=request.user, data=serializer.validated_data)
        return Response(ProfileSerializer(user).data)


class DeleteAccountView(APIView):
    """Permanently delete the logged-in user's account. Requires the password."""

    @extend_schema(request=DeleteAccountInputSerializer, responses={204: None})
    def post(self, request: Request) -> Response:
        serializer = DeleteAccountInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["password"]):
            raise serializers.ValidationError({"password": [_("Incorrect password.")]})

        services.user_delete_account(user=request.user)
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Addresses ---------------------------------------------------------------


class AddressListCreateView(APIView):
    """List your saved addresses, or add a new one."""

    @extend_schema(responses=AddressOutputSerializer(many=True))
    def get(self, request: Request) -> Response:
        addresses = selectors.address_list(user=request.user)
        return Response(AddressOutputSerializer(addresses, many=True).data)

    @extend_schema(request=AddressInputSerializer, responses={201: AddressOutputSerializer})
    def post(self, request: Request) -> Response:
        serializer = AddressInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        address = services.address_create(
            user=request.user,
            data=data,
            latitude=data.get("latitude"),
            longitude=data.get("longitude"),
            make_default=data["make_default"],
        )
        return Response(AddressOutputSerializer(address).data, status=status.HTTP_201_CREATED)


class AddressDetailView(APIView):
    """View, change or delete one of your saved addresses."""

    @extend_schema(responses=AddressOutputSerializer)
    def get(self, request: Request, address_id: int) -> Response:
        address = selectors.address_get(user=request.user, address_id=address_id)
        return Response(AddressOutputSerializer(address).data)

    @extend_schema(request=AddressInputSerializer, responses=AddressOutputSerializer)
    def patch(self, request: Request, address_id: int) -> Response:
        address = selectors.address_get(user=request.user, address_id=address_id)
        serializer = AddressInputSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        address = services.address_update(
            address=address,
            data=data,
            latitude=data.get("latitude"),
            longitude=data.get("longitude"),
        )
        return Response(AddressOutputSerializer(address).data)

    @extend_schema(responses={204: None})
    def delete(self, request: Request, address_id: int) -> Response:
        address = selectors.address_get(user=request.user, address_id=address_id)
        services.address_delete(address=address)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AddressSetDefaultView(APIView):
    """Make one of your saved addresses the default."""

    @extend_schema(request=None, responses=AddressOutputSerializer)
    def post(self, request: Request, address_id: int) -> Response:
        address = selectors.address_get(user=request.user, address_id=address_id)
        address = services.address_set_default(address=address)
        return Response(AddressOutputSerializer(address).data)
