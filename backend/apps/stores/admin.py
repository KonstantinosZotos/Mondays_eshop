"""
Django admin screens for HQ: stores (with hours and staff on the same page)
and delivery zones (drawn on a map or imported from a file).
"""

from django.contrib import admin, messages
from django.contrib.gis.admin import GISModelAdmin
from django.core.exceptions import PermissionDenied, ValidationError
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.translation import gettext_lazy as _
from django.utils.translation import ngettext
from modeltranslation.admin import TranslationAdmin

from . import services
from .forms import DeliveryZoneImportForm
from .models import DeliveryZone, OpeningHours, SpecialHours, Store, StoreMembership

# Maps open centred on Athens.
ATHENS_MAP = {"attrs": {"default_lat": 37.98, "default_lon": 23.73, "default_zoom": 11}}


class OpeningHoursInline(admin.TabularInline):
    model = OpeningHours
    extra = 0


class SpecialHoursInline(admin.TabularInline):
    model = SpecialHours
    extra = 0


class DeliveryZoneInline(admin.TabularInline):
    """Zones listed on the store page; edit their shapes under Delivery zones."""

    model = DeliveryZone
    extra = 0
    fields = ["name", "is_active"]
    show_change_link = True
    can_delete = False

    def has_add_permission(self, request, obj=None) -> bool:
        return False  # zones are drawn or imported on their own admin page


class StoreMembershipInline(admin.TabularInline):
    model = StoreMembership
    extra = 0
    autocomplete_fields = ["user"]


@admin.register(Store)
class StoreAdmin(TranslationAdmin, GISModelAdmin):
    gis_widget_kwargs = ATHENS_MAP
    list_display = [
        "name",
        "address",
        "offers_pickup",
        "offers_delivery",
        "paused_until",
        "is_active",
    ]
    list_filter = ["is_active", "offers_delivery", "offers_pickup"]
    search_fields = ["name_el__unaccent", "name_en__unaccent", "address__unaccent"]
    prepopulated_fields = {"slug": ["name_el"]}  # Greek is converted to Latin letters
    inlines = [OpeningHoursInline, SpecialHoursInline, DeliveryZoneInline, StoreMembershipInline]
    fieldsets = [
        (None, {"fields": ["name", "slug", "is_active"]}),
        (_("Contact and location"), {"fields": ["address", "phone", "email", "location"]}),
        (
            _("Ordering"),
            {
                "fields": [
                    "paused_until",
                    ("offers_pickup", "default_pickup_minutes"),
                    ("offers_delivery", "default_delivery_minutes"),
                    ("delivery_fee", "min_order_for_delivery"),
                    "auto_accept",
                ]
            },
        ),
        (_("xqpos POS"), {"fields": ["sends_to_xqpos"]}),
    ]


@admin.register(DeliveryZone)
class DeliveryZoneAdmin(GISModelAdmin):
    gis_widget_kwargs = ATHENS_MAP
    list_display = ["name", "store", "is_active"]
    list_filter = ["store", "is_active"]
    search_fields = ["name__unaccent", "store__name_el__unaccent", "store__name_en__unaccent"]
    # Adds an "Import from file" button above the list (see the template).
    change_list_template = "admin/stores/deliveryzone/change_list.html"

    def get_urls(self):
        import_url = path(
            "import/",
            self.admin_site.admin_view(self.import_view),
            name="stores_deliveryzone_import",
        )
        return [import_url, *super().get_urls()]

    def import_view(self, request: HttpRequest) -> HttpResponse:
        if not self.has_add_permission(request):
            raise PermissionDenied

        form = DeliveryZoneImportForm(request.POST or None, request.FILES or None)
        if request.method == "POST" and form.is_valid():
            try:
                zones = services.delivery_zones_import(
                    store=form.cleaned_data["store"],
                    file=form.cleaned_data["file"],
                    replace_existing=form.cleaned_data["replace_existing"],
                )
            except ValidationError as error:
                form.add_error("file", error)
            else:
                self.message_user(
                    request,
                    ngettext("Imported %(count)d zone.", "Imported %(count)d zones.", len(zones))
                    % {"count": len(zones)},
                    messages.SUCCESS,
                )
                return HttpResponseRedirect(reverse("admin:stores_deliveryzone_changelist"))

        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta,
            "title": _("Import delivery zones"),
            "form": form,
        }
        return TemplateResponse(request, "admin/stores/deliveryzone/import.html", context)
