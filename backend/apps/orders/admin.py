"""
Orders in Django admin: read-only for now (orders are created by checkout).
Accepting and rejecting orders arrives in step 7c, then moves to the store
portal in step 8.
"""

from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from .models import Order, OrderEvent, OrderItem


class ReadOnlyInline(admin.TabularInline):
    extra = 0
    can_delete = False

    def has_add_permission(self, request, obj=None) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False


class OrderItemInline(ReadOnlyInline):
    model = OrderItem
    fields = [
        "quantity",
        "product_name",
        "product_sku",
        "options",
        "unit_price",
        "vat_rate",
        "line_total",
    ]
    readonly_fields = fields

    @admin.display(description=_("options"))
    def options(self, item: OrderItem) -> str:
        """ "Milk: Oat milk, Extras: Syrup (Caramel)": nested choices in brackets."""
        chosen = list(item.modifiers.all())

        def label(modifier) -> str:
            children = [c.modifier_name for c in chosen if c.parent_id == modifier.id]
            text = f"{modifier.group_name}: {modifier.modifier_name}"
            return f"{text} ({', '.join(children)})" if children else text

        return ", ".join(label(m) for m in chosen if m.parent_id is None)


class OrderEventInline(ReadOnlyInline):
    model = OrderEvent
    fields = [
        "created_at",
        "event_type",
        "from_status",
        "to_status",
        "estimated_at",
        "actor",
        "note",
    ]
    readonly_fields = fields


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = [
        "number",
        "placed_at",
        "store",
        "status",
        "fulfilment",
        "customer_name",
        "total",
    ]
    list_filter = ["status", "store", "fulfilment", "payment_method"]
    search_fields = ["number", "customer_name", "customer_email", "customer_phone"]
    list_select_related = ["store"]
    date_hierarchy = "placed_at"
    inlines = [OrderItemInline, OrderEventInline]
    fieldsets = [
        (None, {"fields": ["number", "status", "store", "fulfilment", "placed_at", "accept_by"]}),
        (
            _("Customer"),
            {"fields": ["customer_name", "customer_email", "customer_phone", "user", "language"]},
        ),
        (
            _("Delivery"),
            {
                "fields": [
                    ("delivery_street", "delivery_street_number"),
                    ("delivery_floor", "delivery_doorbell_name"),
                    ("delivery_city", "delivery_postal_code"),
                    "delivery_notes",
                ]
            },
        ),
        (_("Order"), {"fields": ["customer_notes", "payment_method", "payment_status"]}),
        (
            _("Totals"),
            {"fields": ["subtotal", "discount_total", "delivery_fee", "total", "currency"]},
        ),
        (
            _("Store answer"),
            {"fields": ["accepted_at", "estimated_at", "rejection_reason", "completed_at"]},
        ),
    ]

    def get_readonly_fields(self, request, obj=None):
        return [f.name for f in Order._meta.fields]  # everything is read-only for now

    def has_add_permission(self, request) -> bool:
        return False  # orders come from checkout

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related("items__modifiers")
