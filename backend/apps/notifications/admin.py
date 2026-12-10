from django.contrib import admin

from .models import EmailLog, PushDevice, PushSettings


@admin.register(EmailLog)
class EmailLogAdmin(admin.ModelAdmin):
    list_display = ["created_at", "template", "recipient", "order", "status", "sent_at"]
    list_filter = ["status", "template"]
    search_fields = ["recipient", "order__number"]
    list_select_related = ["order"]
    readonly_fields = [f.name for f in EmailLog._meta.fields]

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False


@admin.register(PushSettings)
class PushSettingsAdmin(admin.ModelAdmin):
    """One row: which order updates notify the customer's phone."""

    fieldsets = [
        (
            None,
            {
                "description": "Notifications to the phones of customers with the app. "
                "Emails are sent as before, whatever is chosen here.",
                "fields": [
                    "accepted",
                    "ready",
                    "out_for_delivery",
                    "rejected",
                    "not_responded",
                    "cancelled",
                    "estimate_changed",
                    "completed",
                ],
            },
        )
    ]

    def has_add_permission(self, request) -> bool:
        return not PushSettings.objects.exists()

    def has_delete_permission(self, request, obj=None) -> bool:
        return False


@admin.register(PushDevice)
class PushDeviceAdmin(admin.ModelAdmin):
    list_display = ["user", "platform", "updated_at"]
    list_filter = ["platform"]
    search_fields = ["user__email"]
    readonly_fields = ["user", "token", "platform", "created_at", "updated_at"]

    def has_add_permission(self, request) -> bool:
        return False
