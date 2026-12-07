from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from .models import PosOrder


@admin.register(PosOrder)
class PosOrderAdmin(admin.ModelAdmin):
    """What was sent to xqpos, when, and why something wasn't (read-only)."""

    list_display = ["order", "store", "status", "attempts", "xqpos_number", "sent_at", "error"]
    list_filter = ["status", "order__store"]
    search_fields = ["order__number", "xqpos_id"]
    list_select_related = ["order__store"]
    readonly_fields = [f.name for f in PosOrder._meta.fields]

    @admin.display(description=_("store"), ordering="order__store__name")
    def store(self, pos: PosOrder):
        return pos.order.store

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False
