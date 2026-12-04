"""
Serializers convert between JSON and Python.

Input and output serializers are separate on purpose: what a client may send
(e.g. "make_default") differs from what it gets back (e.g. "id", "is_default").
"""

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from .models import Address, User

# --- Profile -----------------------------------------------------------------


class ProfileSerializer(serializers.ModelSerializer):
    """Read with GET, changed with PATCH (partial: send only what changes)."""

    phone = PhoneNumberField()

    class Meta:
        model = User
        fields = [
            "email",
            "first_name",
            "last_name",
            "phone",
            "preferred_language",
            "marketing_opt_in",
            "date_joined",
        ]
        read_only_fields = ["email", "date_joined"]
        # Always present in responses (PATCH requests may still send any subset).
        extra_kwargs = {
            field: {"required": True}
            for field in ["first_name", "last_name", "preferred_language", "marketing_opt_in"]
        }


class DeleteAccountInputSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, help_text=_("Current password, to confirm."))


# --- Addresses ---------------------------------------------------------------


class AddressOutputSerializer(serializers.ModelSerializer):
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()

    class Meta:
        model = Address
        fields = [
            "id",
            "label",
            "street",
            "street_number",
            "floor",
            "doorbell_name",
            "city",
            "postal_code",
            "notes",
            "latitude",
            "longitude",
            "is_default",
        ]
        read_only_fields = fields  # output only: also marks them required in the API schema

    @extend_schema_field({"type": "number", "format": "double", "nullable": True})
    def get_latitude(self, address: Address) -> float | None:
        return address.location.y if address.location else None

    @extend_schema_field({"type": "number", "format": "double", "nullable": True})
    def get_longitude(self, address: Address) -> float | None:
        return address.location.x if address.location else None


class AddressInputSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=50, required=False, allow_blank=True)
    street = serializers.CharField(max_length=255)
    street_number = serializers.CharField(max_length=20)
    floor = serializers.CharField(max_length=20)  # required for delivery
    doorbell_name = serializers.CharField(max_length=100)
    city = serializers.CharField(max_length=100)
    postal_code = serializers.CharField(max_length=10)
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True)
    # From the address search: every saved address can be checked against delivery zones.
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)
    make_default = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs: dict) -> dict:
        # Edits (PATCH) may leave the location out, but not send only half of it.
        if ("latitude" in attrs) != ("longitude" in attrs):
            raise serializers.ValidationError(_("Send both latitude and longitude, or neither."))
        return attrs
