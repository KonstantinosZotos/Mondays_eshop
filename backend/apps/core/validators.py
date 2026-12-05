"""Validators shared by several modules."""

from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.utils.deconstruct import deconstructible
from django.utils.translation import gettext_lazy as _

IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"]


@deconstructible  # lets migrations store this validator with its settings
class MaxFileSizeValidator:
    """Rejects uploaded files larger than `max_mb` megabytes."""

    def __init__(self, max_mb: int) -> None:
        self.max_mb = max_mb

    def __call__(self, file) -> None:
        if file.size > self.max_mb * 1024 * 1024:
            raise ValidationError(
                _("The file is too large. The maximum size is %(max)s MB."),
                code="file_too_large",
                params={"max": self.max_mb},
            )

    def __eq__(self, other: object) -> bool:
        return isinstance(other, MaxFileSizeValidator) and self.max_mb == other.max_mb


# Menu images: common web formats, at most 2 MB. ImageField also checks that the
# file really is an image (Pillow must be able to open it).
image_validators = [FileExtensionValidator(IMAGE_EXTENSIONS), MaxFileSizeValidator(2)]


def validate_mp4(file) -> None:
    """
    An MP4 video (what every browser plays). It starts with an "ftyp" box;
    checked so a renamed file of another kind is refused.
    """
    file.seek(0)
    head = file.read(12)
    file.seek(0)
    if len(head) < 12 or head[4:8] != b"ftyp":
        raise ValidationError(
            _("This is not an MP4 video. Export it as MP4 (H.264) and try again."),
            code="not_mp4",
        )
