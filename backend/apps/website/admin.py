from adminsortable2.admin import SortableAdminMixin
from django.contrib import admin
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _
from modeltranslation.admin import TranslationAdmin

from .models import FeaturedProduct, GalleryPhoto, Inquiry


@admin.register(GalleryPhoto)
class GalleryPhotoAdmin(SortableAdminMixin, TranslationAdmin):
    """Drag the rows to change the order on the site."""

    list_display = ["preview", "__str__", "has_video", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["alt_el__unaccent", "alt_en__unaccent"]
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


@admin.register(FeaturedProduct)
class FeaturedProductAdmin(SortableAdminMixin, admin.ModelAdmin):
    """
    The products of the home page's "favourites", in this order (drag the
    rows). With none chosen, the site shows each category's best sellers.
    Changes appear after the site is rebuilt.
    """

    list_display = ["preview", "product", "category"]
    autocomplete_fields = ["product"]
    list_select_related = ["product__category"]

    @admin.display(description=_("category"))
    def category(self, featured: FeaturedProduct) -> str:
        return str(featured.product.category)

    @admin.display(description=_("photo"))
    def preview(self, featured: FeaturedProduct) -> str:
        if not featured.product.image:
            return _("no photo: not shown")
        return format_html(
            '<img src="{}" style="height:60px;border-radius:6px">', featured.product.image.url
        )


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    """The site's contact and franchise messages. Each is also emailed to HQ."""

    list_display = ["created_at", "kind", "name", "email", "phone", "area", "is_handled"]
    list_display_links = ["created_at", "name"]
    list_editable = ["is_handled"]
    list_filter = ["kind", "is_handled", "created_at"]
    search_fields = ["name__unaccent", "email", "phone", "area__unaccent", "message__unaccent"]
    date_hierarchy = "created_at"
    fields = [
        "kind",
        "created_at",
        "name",
        "email",
        "phone",
        "area",
        "language",
        "message",
        "is_handled",
        "notes",
    ]
    readonly_fields = [
        "kind",
        "created_at",
        "name",
        "email",
        "phone",
        "area",
        "language",
        "message",
    ]

    def has_add_permission(self, request) -> bool:
        return False  # messages only come from the site
