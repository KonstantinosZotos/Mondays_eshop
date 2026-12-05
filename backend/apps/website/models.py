"""
Content of the marketing site that HQ manages in admin.

GalleryPhoto: the photos of the site's gallery page. Photos straight from a
camera are large (5-10 MB, 6000 pixels), so on save each one is made web-sized
(at most 2000 pixels, JPEG) and gets a small copy for the grid (thumbnail).
An item can also have a video: the photo is then its cover in the grid, and
the video plays when the item is opened.
"""

from io import BytesIO
from pathlib import Path

from django.core.files.base import ContentFile
from django.core.validators import FileExtensionValidator
from django.db import models
from django.utils.text import slugify
from django.utils.translation import gettext_lazy as _
from PIL import Image, ImageOps

from apps.core.models import TimeStampedModel
from apps.core.validators import IMAGE_EXTENSIONS, MaxFileSizeValidator, validate_mp4

WEB_SIZE = 2000  # longest side of the photo shown when opened
THUMBNAIL_WIDTH = 700  # the grid's copy


class GalleryPhoto(TimeStampedModel):
    image = models.ImageField(
        _("photo"),
        upload_to="website/gallery/",
        validators=[FileExtensionValidator(IMAGE_EXTENSIONS), MaxFileSizeValidator(15)],
        help_text=_("Large photos are made smaller automatically."),
    )
    thumbnail = models.ImageField(
        _("thumbnail"), upload_to="website/gallery/thumbnails/", blank=True, editable=False
    )
    video = models.FileField(
        _("video"),
        upload_to="website/gallery/videos/",
        blank=True,
        validators=[FileExtensionValidator(["mp4"]), MaxFileSizeValidator(100), validate_mp4],
        help_text=_(
            "Optional. An MP4 video of up to 100 MB; the photo above is its cover. "
            "From an iPhone, choose “Most Compatible” in Settings → Camera → Formats, "
            "or export the video as MP4."
        ),
    )
    # size of the web copy, so the site can keep its place before it loads
    width = models.PositiveIntegerField(_("width"), default=0, editable=False)
    height = models.PositiveIntegerField(_("height"), default=0, editable=False)
    alt = models.CharField(
        _("description"),
        max_length=200,
        blank=True,
        help_text=_(
            "What the photo shows, for people who can't see it and for search engines: "
            "Barista preparing a freddo espresso."
        ),
    )
    sort_order = models.PositiveIntegerField(
        _("sort order"), default=0, db_index=True, help_text=_("Smaller numbers come first.")
    )
    is_active = models.BooleanField(_("shown"), default=True)

    class Meta:
        verbose_name = _("gallery photo")
        verbose_name_plural = _("gallery photos")
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return self.alt or Path(self.image.name).name

    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._image_name_at_load = self.image.name if self.image else ""

    def save(self, *args, **kwargs) -> None:
        if self.image and (not self.thumbnail or self.image.name != self._image_name_at_load):
            self._make_web_sizes()
        super().save(*args, **kwargs)
        self._image_name_at_load = self.image.name

    def _make_web_sizes(self) -> None:
        """A web-sized JPEG of the photo and a thumbnail, both turned upright."""
        self.image.open()
        self.image.seek(0)
        with Image.open(self.image) as source:
            picture = ImageOps.exif_transpose(source).convert("RGB")  # phones store rotation apart
        stem = slugify(Path(self.image.name).stem, allow_unicode=False) or "photo"

        web = picture.copy()
        web.thumbnail((WEB_SIZE, WEB_SIZE))
        self.image.save(f"{stem}.jpg", _jpeg(web, quality=82), save=False)
        self.width, self.height = web.size

        small = picture.copy()
        small.thumbnail((THUMBNAIL_WIDTH, THUMBNAIL_WIDTH * 3))
        self.thumbnail.save(f"{stem}.jpg", _jpeg(small, quality=78), save=False)


def _jpeg(picture: Image.Image, quality: int) -> ContentFile:
    buffer = BytesIO()
    picture.save(buffer, "JPEG", quality=quality, optimize=True, progressive=True)
    return ContentFile(buffer.getvalue())
