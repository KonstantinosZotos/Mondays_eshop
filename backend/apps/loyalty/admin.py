"""HQ sets the points scheme, follows customers' balances and corrects them."""

from django import forms
from django.contrib import admin, messages
from django.utils.translation import gettext_lazy as _
from modeltranslation.admin import TranslationStackedInline

from .models import LoyaltyAccount, PointsProgram, PointsRule, PointsTransaction
from .services import points_adjust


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
    search_fields = ["user__email", "user__first_name", "user__last_name", "member_code"]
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
    search_fields = ["account__user__email", "note"]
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
