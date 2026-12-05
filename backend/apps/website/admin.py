from adminsortable2.admin import SortableAdminMixin
from django.contrib import admin
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _
from modeltranslation.admin import TranslationAdmin

from .models import GalleryPhoto


@admin.register(GalleryPhoto)
class GalleryPhotoAdmin(SortableAdminMixin, TranslationAdmin):
    """Drag the rows to change the order on the site."""

    list_display = ["preview", "__str__", "has_video", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["alt"]
    fields = ["image", "preview", "video", "alt", "is_active"]
    readonly_fields = ["preview"]

    @admin.display(description=_("video"), boolean=True)
    def has_video(self, photo: GalleryPhoto) -> bool:
        return bool(photo.video)

    @admin.display(description=_("preview"))
    def preview(self, photo: GalleryPhoto) -> str:
        if not photo.thumbnail:
            return "—"
        return format_html(
            '<img src="{}" style="height:90px;border-radius:6px">', photo.thumbnail.url
        )
