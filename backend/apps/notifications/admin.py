from django.contrib import admin

from .models import EmailLog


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
