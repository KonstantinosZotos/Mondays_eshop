from rest_framework import serializers

from .models import GalleryPhoto


class GalleryPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = GalleryPhoto
        fields = ["id", "image", "thumbnail", "video", "width", "height", "alt"]
        read_only_fields = fields
