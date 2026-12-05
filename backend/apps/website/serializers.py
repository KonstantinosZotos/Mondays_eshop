from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from .models import GalleryPhoto, Inquiry


class GalleryPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = GalleryPhoto
        fields = ["id", "image", "thumbnail", "video", "width", "height", "alt"]
        read_only_fields = fields


class FeaturedSerializer(serializers.Serializer):
    products = serializers.ListField(
        child=serializers.IntegerField(),
        help_text="Product ids in HQ's order. Empty: HQ chose none, show the best sellers.",
    )


class InquirySerializer(serializers.ModelSerializer):
    """
    What the contact and franchise forms send. `website` is a trap for spam
    robots: the field is hidden from people, so only robots, which fill every
    field they find, put something in it.
    """

    website = serializers.CharField(required=False, allow_blank=True, write_only=True)

    class Meta:
        model = Inquiry
        fields = ["kind", "name", "email", "phone", "area", "message", "website"]

    def validate_name(self, value: str) -> str:
        return " ".join(value.split())  # one line: it goes into the email's subject

    def validate(self, data: dict) -> dict:
        required = {
            Inquiry.Kind.CONTACT: ["message"],
            Inquiry.Kind.FRANCHISE: ["phone", "area"],
        }[data["kind"]]
        missing = {field: _("This field is required.") for field in required if not data.get(field)}
        if missing:
            raise serializers.ValidationError(missing)
        return data
