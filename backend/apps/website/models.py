"""
Content of the marketing site that HQ manages in admin.

GalleryPhoto: the photos of the site's gallery page. Photos straight from a
camera are large (5-10 MB, 6000 pixels), so on save each one is made web-sized
(at most 2000 pixels, JPEG) and gets a small copy for the grid (thumbnail).
An item can also have a video: the photo is then its cover in the grid, and
the video plays when the item is opened.

FeaturedProduct: the products HQ picks for the home page's "favourites".

Inquiry: a message sent through the site's contact or franchise form. Saved
first, so nothing is lost if the email to HQ fails, then emailed to HQ.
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


class FeaturedProduct(models.Model):
    product = models.OneToOneField(
        "catalog.Product",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("product"),
        help_text=_("Only products with a photo are shown, and only while they are on a menu."),
    )
    sort_order = models.PositiveIntegerField(_("sort order"), default=0, db_index=True)

    class Meta:
        verbose_name = _("home page favourite")
        verbose_name_plural = _("home page favourites")
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return str(self.product)


class Inquiry(TimeStampedModel):
    class Kind(models.TextChoices):
        CONTACT = "contact", _("Contact")
        FRANCHISE = "franchise", _("Franchise")

    kind = models.CharField(_("form"), max_length=10, choices=Kind.choices)
    name = models.CharField(_("name"), max_length=100)
    email = models.EmailField(_("email"))
    phone = models.CharField(_("phone"), max_length=30, blank=True)
    area = models.CharField(
        _("area of interest"), max_length=120, blank=True, help_text=_("Franchise form only.")
    )
    message = models.TextField(_("message"), max_length=3000, blank=True)
    language = models.CharField(_("language"), max_length=5, default="el")
    is_handled = models.BooleanField(
        _("handled"), default=False, help_text=_("Tick once someone has replied.")
    )
    notes = models.TextField(
        _("internal notes"), blank=True, help_text=_("Only seen here, e.g. who replied and when.")
    )

    class Meta:
        verbose_name = _("message from the site")
        verbose_name_plural = _("messages from the site")
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.get_kind_display()} · {self.name}"
