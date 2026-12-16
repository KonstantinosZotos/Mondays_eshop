"""
Django admin screens for HQ to manage the menu.

Ordering: lists can be re-ordered by dragging rows (django-admin-sortable2),
and the sort order can also be typed on each item's page.
"""

from adminsortable2.admin import SortableAdminBase, SortableAdminMixin, SortableTabularInline
from django.contrib import admin, messages
from django.db import models
from django.db.models import QuerySet
from django.forms import NumberInput, TextInput
from django.http import HttpRequest
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from django.utils.translation import ngettext
from modeltranslation.admin import TranslationAdmin, TranslationTabularInline

from . import services
from .models import (
    Catalogue,
    CatalogueModifierPrice,
    CatalogueProduct,
    CatalogueStore,
    Category,
    Modifier,
    ModifierChildGroup,
    ModifierGroup,
    Product,
    ProductModifierGroup,
    StoreModifierAvailability,
    StoreProductAvailability,
    out_of_stock_at,
)


class DragOrTypeOrderMixin(SortableAdminMixin):
    """
    Drag rows in the list to re-order them, or type a sort order on the item's
    page. New items go to the end of the list unless a sort order was typed.
    """

    def save_model(self, request, obj, form, change) -> None:
        if not change and obj.sort_order == 0:
            super().save_model(request, obj, form, change)  # put it at the end
        else:
            admin.ModelAdmin.save_model(self, request, obj, form, change)  # keep the number


# --- Menu ----------------------------------------------------------------------------


@admin.register(Category)
class CategoryAdmin(DragOrTypeOrderMixin, TranslationAdmin):
    list_display = ["name", "slug", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name_el__unaccent", "name_en__unaccent"]
    prepopulated_fields = {"slug": ["name_el"]}  # Greek is converted to Latin letters
    fieldsets = [(None, {"fields": ["name", "slug", "image", "sort_order", "is_active"]})]


class ProductModifierGroupInline(SortableTabularInline):
    model = ProductModifierGroup
    extra = 0
    autocomplete_fields = ["modifier_group"]
    verbose_name_plural = _("Modifier groups (drag to re-order)")


class ProductPriceInline(admin.TabularInline):
    """The product's price in each catalogue."""

    model = CatalogueProduct
    extra = 0
    fields = ["catalogue", "price", "is_available"]


class ProductUnavailableInline(admin.TabularInline):
    model = StoreProductAvailability
    extra = 0
    fields = ["store", "unavailable_until"]


@admin.register(Product)
class ProductAdmin(DragOrTypeOrderMixin, SortableAdminBase, TranslationAdmin):
    list_display = ["name", "sku", "category", "vat_rate", "is_active"]
    list_filter = ["category", "is_active", "vat_rate"]
    # Both languages whatever the admin is shown in (imported products have only Greek);
    # «μπαρα» finds «Μπάρα».
    search_fields = ["name_el__unaccent", "name_en__unaccent", "sku"]
    list_select_related = ["category"]
    inlines = [ProductModifierGroupInline, ProductPriceInline, ProductUnavailableInline]
    fieldsets = [
        (None, {"fields": ["sku", "name", "description", "category", "image"]}),
        (
            _("Sales"),
            {"fields": ["vat_rate", "includes_environmental_tax", "sort_order", "is_active"]},
        ),
    ]


# --- Modifiers ------------------------------------------------------------------------


class ModifierInline(SortableTabularInline, TranslationTabularInline):
    model = Modifier
    extra = 0
    fields = ["name", "price", "sku", "is_default", "is_active"]
    # Narrower inputs, so all columns fit on the screen.
    formfield_overrides = {
        models.CharField: {"widget": TextInput(attrs={"size": 18})},
        models.DecimalField: {"widget": NumberInput(attrs={"step": "0.01", "style": "width: 6em"})},
    }
    show_change_link = True  # nested groups and per-store stock are set on the modifier page
    verbose_name_plural = _("Options (drag to re-order; open one to give it nested groups)")


@admin.register(ModifierGroup)
class ModifierGroupAdmin(SortableAdminBase, TranslationAdmin):
    list_display = ["internal_name", "name", "min_choices", "max_choices"]
    search_fields = ["internal_name__unaccent", "name_el__unaccent", "name_en__unaccent"]
    inlines = [ModifierInline]
    fieldsets = [(None, {"fields": ["internal_name", "name", ("min_choices", "max_choices")]})]
    readonly_fields = ["import_code"]

    def get_fieldsets(self, request, obj=None):
        fieldsets = super().get_fieldsets(request, obj)
        if obj and obj.import_code:  # only imported groups have one
            return [*fieldsets, (_("Menu import"), {"fields": ["import_code"]})]
        return fieldsets


class ModifierChildGroupInline(SortableTabularInline):
    model = ModifierChildGroup
    fk_name = "modifier"
    extra = 0
    autocomplete_fields = ["child_group"]
    verbose_name_plural = _("Nested groups: choosing this option opens them")


class ModifierPriceInline(admin.TabularInline):
    model = CatalogueModifierPrice
    extra = 0
    verbose_name_plural = _("Different price in a catalogue")


class ModifierUnavailableInline(admin.TabularInline):
    model = StoreModifierAvailability
    extra = 0
    fields = ["store", "unavailable_until"]


@admin.register(Modifier)
class ModifierAdmin(SortableAdminBase, TranslationAdmin):
    """Usually reached from its group's page ("Change" next to an option)."""

    list_display = ["name", "group", "price", "is_active"]
    list_filter = ["group", "is_active"]
    search_fields = [
        "name_el__unaccent",
        "name_en__unaccent",
        "group__internal_name__unaccent",
        "sku",
    ]
    list_select_related = ["group"]
    inlines = [ModifierChildGroupInline, ModifierPriceInline, ModifierUnavailableInline]
    fieldsets = [
        (None, {"fields": ["group", "name", "price", "sku"]}),
        (_("Display"), {"fields": ["is_default", "sort_order", "is_active"]}),
    ]


# --- Catalogues ------------------------------------------------------------------------


class CatalogueStoreInline(admin.TabularInline):
    model = CatalogueStore
    extra = 0
    verbose_name_plural = _("Stores using this catalogue (a store uses one catalogue)")


class CatalogueProductInline(admin.TabularInline):
    model = CatalogueProduct
    extra = 0
    fields = ["product", "price", "is_available"]
    autocomplete_fields = ["product"]
    ordering = ["product__category__sort_order", "product__sort_order"]


class CatalogueModifierPriceInline(admin.TabularInline):
    model = CatalogueModifierPrice
    extra = 0
    autocomplete_fields = ["modifier"]
    verbose_name_plural = _("Modifier prices that differ from the default")


@admin.register(Catalogue)
class CatalogueAdmin(admin.ModelAdmin):
    list_display = ["name", "currency", "store_names", "is_active"]
    inlines = [CatalogueStoreInline, CatalogueProductInline, CatalogueModifierPriceInline]
    actions = ["add_missing_products"]

    def get_queryset(self, request: HttpRequest) -> QuerySet[Catalogue]:
        return super().get_queryset(request).prefetch_related("stores")

    @admin.display(description=_("stores"))
    def store_names(self, catalogue: Catalogue) -> str:
        return ", ".join(store.name for store in catalogue.stores.all()) or "—"

    @admin.action(description=_("Add all active products missing from the catalogue"))
    def add_missing_products(self, request: HttpRequest, queryset: QuerySet[Catalogue]) -> None:
        for catalogue in queryset:
            count = services.catalogue_add_missing_products(catalogue=catalogue)
            self.message_user(
                request,
                ngettext(
                    "%(catalogue)s: added %(count)d product as unavailable at €0.00. "
                    "Set its price and tick “available”.",
                    "%(catalogue)s: added %(count)d products as unavailable at €0.00. "
                    "Set their prices and tick “available”.",
                    count,
                )
                % {"catalogue": catalogue, "count": count},
                messages.SUCCESS if count else messages.INFO,
            )


# --- Out of stock ----------------------------------------------------------------------


class StillOutOfStockFilter(admin.SimpleListFilter):
    title = _("status")
    parameter_name = "status"

    def lookups(self, request, model_admin):
        return [("current", _("Still out of stock")), ("expired", _("Back in stock"))]

    def queryset(self, request, queryset):
        now = timezone.now()
        if self.value() == "current":
            return queryset.filter(out_of_stock_at(now))
        if self.value() == "expired":
            return queryset.filter(unavailable_until__lte=now)
        return queryset


@admin.register(StoreProductAvailability)
class StoreProductAvailabilityAdmin(admin.ModelAdmin):
    empty_value_display = _("Until turned back on")  # no end time
    list_display = ["product", "store", "unavailable_until"]
    list_filter = [StillOutOfStockFilter, "store"]
    autocomplete_fields = ["product"]
    list_select_related = ["product", "store"]


@admin.register(StoreModifierAvailability)
class StoreModifierAvailabilityAdmin(admin.ModelAdmin):
    empty_value_display = _("Until turned back on")  # no end time
    list_display = ["modifier", "store", "unavailable_until"]
    list_filter = [StillOutOfStockFilter, "store"]
    autocomplete_fields = ["modifier"]
    list_select_related = ["modifier__group", "store"]
