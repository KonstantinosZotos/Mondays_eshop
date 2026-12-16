"""HQ sets the points scheme, follows customers' balances and corrects them."""

from django import forms
from django.contrib import admin, messages
from django.utils.translation import gettext_lazy as _
from modeltranslation.admin import TranslationAdmin, TranslationStackedInline

from .models import (
    LoyaltyAccount,
    PointsProgram,
    PointsRule,
    PointsTransaction,
    StampCard,
    StampCardProgram,
    StampTransaction,
)
from .services import points_adjust
from .stamp_services import stamps_adjust


class PointsRuleForm(forms.ModelForm):
    def clean(self) -> dict:
        data = super().clean()
        if not data.get("DELETE") and not data.get("products") and not data.get("categories"):
            raise forms.ValidationError(_("Choose the products or categories that earn points."))
        return data


class PointsRuleInline(TranslationStackedInline):
    """Extra points per item: "10 points for every coffee"."""

    model = PointsRule
    form = PointsRuleForm
    extra = 0
    fields = ["name", "points_per_item", "products", "categories"]
    autocomplete_fields = ["products", "categories"]


@admin.register(PointsProgram)
class PointsProgramAdmin(admin.ModelAdmin):
    inlines = [PointsRuleInline]
    list_display = [
        "name",
        "is_active",
        "points_per_euro",
        "points_per_order",
        "reward",
        "min_points_to_redeem",
        "max_redeem_percent",
        "expire_after_inactive_months",
    ]
    fieldsets = [
        (None, {"fields": ["name", "is_active"]}),
        (
            _("Earning points"),
            {
                "fields": ["points_per_euro", "points_per_order", "welcome_bonus_points"],
                "description": _(
                    "Points are added when an order is completed. Combine points per euro, "
                    "points per order and points per item (below) as you like; 0 turns one off."
                ),
            },
        ),
        (
            _("Using points"),
            {
                "fields": [
                    ("reward_points", "reward_value"),
                    "redeem_in_steps",
                    "min_points_to_redeem",
                    "max_redeem_percent",
                ]
            },
        ),
        (_("Expiry"), {"fields": ["expire_after_inactive_months"]}),
    ]

    @admin.display(description=_("reward"))
    def reward(self, program: PointsProgram) -> str:
        return f"{program.reward_points} = {program.reward_value} €"


class TransactionInline(admin.TabularInline):
    model = PointsTransaction
    fields = ["created_at", "kind", "points", "order", "note", "created_by"]
    readonly_fields = fields
    extra = 0
    can_delete = False
    ordering = ["-created_at"]

    def has_add_permission(self, request, obj=None) -> bool:
        return False


@admin.register(LoyaltyAccount)
class LoyaltyAccountAdmin(admin.ModelAdmin):
    list_display = ["user", "points_balance", "member_code", "last_activity_at"]
    search_fields = [
        "user__email",
        "user__first_name__unaccent",
        "user__last_name__unaccent",
        "member_code",
    ]
    readonly_fields = ["user", "member_code", "points_balance", "last_activity_at"]
    inlines = [TransactionInline]

    def has_add_permission(self, request) -> bool:
        return False  # accounts are created when a customer first uses points


@admin.register(PointsTransaction)
class PointsTransactionAdmin(admin.ModelAdmin):
    """
    The full history (read-only). "Add" is the correction form: choose the
    customer, the points (+ or -) and why; it's recorded with your name.
    """

    list_display = ["created_at", "account", "kind", "points", "order", "note", "created_by"]
    list_filter = ["kind"]
    search_fields = ["account__user__email", "note__unaccent"]
    autocomplete_fields = ["account"]
    fields = ["account", "points", "note"]

    def has_change_permission(self, request, obj=None) -> bool:
        return False

    def has_delete_permission(self, request, obj=None) -> bool:
        return False

    def save_model(self, request, obj, form, change) -> None:
        row = points_adjust(account=obj.account, points=obj.points, note=obj.note, by=request.user)
        obj.pk = row.pk  # so admin's "added" message and redirect find it
        messages.info(
            request, _("New balance: %(points)s points.") % {"points": row.account.points_balance}
        )


# --- Stamp cards ---------------------------------------------------------------------------


class StampCardProgramForm(forms.ModelForm):
    def clean(self) -> dict:
        data = super().clean()
        if not data.get("earn_products") and not data.get("earn_categories"):
            raise forms.ValidationError(_("Choose the products or categories that earn stamps."))
        if not data.get("reward_products") and not data.get("reward_categories"):
            raise forms.ValidationError(
                _("Choose the products or categories that can be the reward.")
            )
        return data


@admin.register(StampCardProgram)
class StampCardProgramAdmin(TranslationAdmin):
    form = StampCardProgramForm
    list_display = ["name", "is_active", "stamps_required", "valid_until", "card_count"]
    list_filter = ["is_active"]
    autocomplete_fields = [
        "earn_products",
        "earn_categories",
        "reward_products",
        "reward_categories",
    ]
    fieldsets = [
        (None, {"fields": ["name", "is_active"]}),
        (
            _("Collecting stamps"),
            {"fields": ["earn_products", "earn_categories", "stamps_per_item", "stamps_required"]},
        ),
        (
            _("The reward"),
            {
                "fields": ["reward_products", "reward_categories", "reward_max_value"],
                "description": _(
                    "When the card is full, the cheapest of these in the cart becomes free "
                    "(with its options). The free item earns no stamp."
                ),
            },
        ),
        (
            _("Dates and expiry"),
            {"fields": [("valid_from", "valid_until"), "expire_after_inactive_months"]},
        ),
    ]

    @admin.display(description=_("customers"))
    def card_count(self, program: StampCardProgram) -> int:
        return program.cards.count()


class StampTransactionInline(admin.TabularInline):
    model = StampTransaction
    fields = ["created_at", "kind", "stamps", "order", "note", "created_by"]
    readonly_fields = fields
    extra = 0
    can_delete = False
    ordering = ["-created_at"]

    def has_add_permission(self, request, obj=None) -> bool:
        return False


@admin.register(StampCard)
class StampCardAdmin(admin.ModelAdmin):
    list_display = ["user", "program", "stamps_balance", "last_activity_at"]
    list_filter = ["program"]
    search_fields = ["user__email", "user__first_name__unaccent", "user__last_name__unaccent"]
    readonly_fields = ["user", "program", "stamps_balance", "last_activity_at"]
    inlines = [StampTransactionInline]

    def has_add_permission(self, request) -> bool:
        return False


@admin.register(StampTransaction)
class StampTransactionAdmin(admin.ModelAdmin):
    """The full history (read-only). "Add" is the correction form."""

    list_display = ["created_at", "card", "kind", "stamps", "order", "note", "created_by"]
    list_filter = ["kind", "card__program"]
    search_fields = ["card__user__email", "note__unaccent"]
    autocomplete_fields = ["card"]
    fields = ["card", "stamps", "note"]

    def has_change_permission(self, request, obj=None) -> bool:
        return False

    def has_delete_permission(self, request, obj=None) -> bool:
        return False

    def save_model(self, request, obj, form, change) -> None:
        row = stamps_adjust(card=obj.card, stamps=obj.stamps, note=obj.note, by=request.user)
        obj.pk = row.pk
        messages.info(
            request, _("New balance: %(stamps)s stamps.") % {"stamps": row.card.stamps_balance}
        )
