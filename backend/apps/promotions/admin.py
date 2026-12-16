"""HQ creates and follows coupons here."""

from django import forms
from django.contrib import admin
from django.db.models import Count, Q
from django.utils.translation import gettext_lazy as _
from modeltranslation.admin import TranslationAdmin

from .models import Coupon, CouponRedemption, DiscountType


class CouponForm(forms.ModelForm):
    def clean(self) -> dict:
        data = super().clean()
        # Checked here, not in Coupon.clean(): the model can't see its many-to-many
        # choices (products, categories) before it is saved.
        if (
            data.get("discount_type") == DiscountType.FREE_PRODUCT
            and not data.get("products")
            and not data.get("categories")
        ):
            raise forms.ValidationError(
                _("Free product: choose the products or categories that can become free.")
            )
        return data


class RedemptionInline(admin.TabularInline):
    """Each use of the coupon, read-only (uses are created by checkout)."""

    model = CouponRedemption
    fields = ["order", "customer_email", "discount_amount", "is_void", "created_at"]
    readonly_fields = fields
    extra = 0
    can_delete = False
    show_change_link = False

    def has_add_permission(self, request, obj=None) -> bool:
        return False


@admin.register(Coupon)
class CouponAdmin(TranslationAdmin):
    form = CouponForm
    list_display = [
        "code",
        "title",
        "is_automatic",
        "discount_type",
        "value",
        "valid_until",
        "uses",
        "is_active",
    ]
    list_filter = ["is_active", "is_automatic", "discount_type", "fulfilment"]
    search_fields = ["code", "title_el__unaccent", "title_en__unaccent", "internal_note__unaccent"]
    filter_horizontal = ["stores", "products", "categories"]
    inlines = [RedemptionInline]
    fieldsets = [
        (None, {"fields": ["is_automatic", "code", "title", "internal_note", "is_active"]}),
        (
            _("Discount"),
            {"fields": ["discount_type", "value", "max_discount"]},
        ),
        (
            _("Products and categories"),
            {
                "fields": ["products", "categories"],
                "description": _(
                    "Free product: the cheapest of these in the cart becomes free. "
                    "Percentage and fixed amount: the discount counts only these. "
                    "Leave both empty for the whole cart."
                ),
            },
        ),
        (
            _("Conditions"),
            {
                "fields": [
                    "min_order_total",
                    "fulfilment",
                    ("valid_from", "valid_until"),
                    "first_order_only",
                    "allow_guests",
                    "combinable_with_loyalty",
                ]
            },
        ),
        (_("Limits"), {"fields": ["usage_limit_total", "usage_limit_per_customer"]}),
        (_("Stores"), {"fields": ["stores"]}),
    ]

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .annotate(use_count=Count("redemptions", filter=Q(redemptions__is_void=False)))
        )

    @admin.display(description=_("uses"), ordering="use_count")
    def uses(self, coupon: Coupon) -> str:
        limit = coupon.usage_limit_total
        return f"{coupon.use_count} / {limit}" if limit else str(coupon.use_count)
