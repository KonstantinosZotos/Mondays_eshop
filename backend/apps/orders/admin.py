"""
Orders in Django admin. The order itself is read-only (it comes from
checkout); staff answer it with the buttons on the order page: accept with an
estimated time, reject, ready / out for delivery, completed. (The store portal
in step 8 gives staff a simpler screen for the same actions.)
"""

from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.db.models import Sum
from django.http import HttpRequest, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.translation import gettext_lazy as _
from django.views.decorators.http import require_POST

from . import workflow
from .models import BlockedCustomer, Order, OrderEvent, OrderItem
from .workflow import OrderStatusError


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
        "notes",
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


# Button name -> what it does. Each receives the order, the staff user and the form.
STAFF_ACTIONS = {
    "accept": lambda order, user, form: workflow.order_accept(
        order=order, actor=user, minutes=int(form.get("minutes") or 0)
    ),
    "reject": lambda order, user, form: workflow.order_reject(
        order=order, actor=user, reason=form.get("reason", "").strip()
    ),
    "ready": lambda order, user, form: workflow.order_mark_ready(order=order, actor=user),
    "out_for_delivery": lambda order, user, form: workflow.order_mark_out_for_delivery(
        order=order, actor=user
    ),
    "complete": lambda order, user, form: workflow.order_complete(order=order, actor=user),
    "estimate": lambda order, user, form: workflow.order_change_estimate(
        order=order, actor=user, minutes=int(form.get("minutes") or 0)
    ),
    "cancel": lambda order, user, form: workflow.order_cancel_by_store(
        order=order, actor=user, reason=form.get("reason", "").strip()
    ),
}


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    change_form_template = "admin/orders/order/change_form.html"
    list_display = [
        "number",
        "placed_at",
        "store",
        "status",
        "fulfilment",
        "channel",
        "customer_name",
        "total",
    ]
    list_filter = ["status", "store", "fulfilment", "channel", "payment_method"]
    search_fields = ["number", "customer_name__unaccent", "customer_email", "customer_phone"]
    list_select_related = ["store"]
    date_hierarchy = "placed_at"
    inlines = [OrderItemInline, OrderEventInline]
    actions = ["cancel_as_test"]
    fieldsets = [
        (
            None,
            {
                "fields": [
                    "number",
                    "status",
                    "store",
                    "fulfilment",
                    "channel",
                    "placed_at",
                    "accept_by",
                ]
            },
        ),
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

    # --- Test orders -------------------------------------------------------------------

    @admin.action(description=_("Cancel as test order"), permissions=["change"])
    def cancel_as_test(self, request: HttpRequest, queryset):
        """
        Orders placed only to try the site: cancelled (even when completed), so
        the reports leave them out, with the customer's stamps and points put
        right and no email or notification. A confirmation page comes first.
        """
        orders = list(queryset.select_related("store", "pos").order_by("number"))
        cancellable = [o for o in orders if o.status not in workflow.FAILED]
        if request.POST.get("confirm") == "yes":
            done = 0
            for order in cancellable:
                try:
                    workflow.order_cancel_as_test(order=order, actor=request.user)
                    done += 1
                except OrderStatusError as error:  # changed meanwhile
                    self.message_user(request, f"#{order.number}: {error}", messages.ERROR)
            self.message_user(
                request,
                _("%(count)s orders cancelled as test orders.") % {"count": done},
                messages.SUCCESS,
            )
            return None  # back to the list
        return TemplateResponse(
            request,
            "admin/orders/order/cancel_as_test.html",
            {
                **self.admin_site.each_context(request),
                "title": _("Cancel as test orders"),
                "opts": self.model._meta,
                "rows": [_test_order_summary(order) for order in cancellable],
                "skipped": [o for o in orders if o not in cancellable],
                "selected": [o.pk for o in orders],
                "action_checkbox_name": admin.helpers.ACTION_CHECKBOX_NAME,
            },
        )

    # --- Staff actions -------------------------------------------------------------------

    def get_urls(self):
        action_url = path(
            "<int:object_id>/action/<str:action>/",
            self.admin_site.admin_view(require_POST(self.action_view)),
            name="orders_order_action",
        )
        return [action_url, *super().get_urls()]

    def action_view(self, request: HttpRequest, object_id: int, action: str):
        order = get_object_or_404(Order, pk=object_id)
        if action not in STAFF_ACTIONS or not self.has_change_permission(request, order):
            raise PermissionDenied
        try:
            STAFF_ACTIONS[action](order, request.user, request.POST)
        except (OrderStatusError, ValueError) as error:
            self.message_user(request, str(error), messages.ERROR)
        else:
            self.message_user(request, _("Order updated."), messages.SUCCESS)
        return HttpResponseRedirect(reverse("admin:orders_order_change", args=[order.pk]))

    def change_view(self, request, object_id, form_url="", extra_context=None):
        order = self.get_object(request, object_id)
        extra_context = {
            **(extra_context or {}),
            # Nothing to save: the order is answered with the action buttons.
            "show_save": False,
            "show_save_and_continue": False,
            "show_save_and_add_another": False,
        }
        if order:
            default_minutes = (
                order.store.default_delivery_minutes
                if order.fulfilment == "delivery"
                else order.store.default_pickup_minutes
            )
            extra_context["staff"] = {
                "can": {
                    name: workflow.can_change(order, status)
                    for name, status in [
                        ("accept", "accepted"),
                        ("reject", "rejected"),
                        ("ready", "ready"),
                        ("out_for_delivery", "out_for_delivery"),
                        ("complete", "completed"),
                        ("cancel", "cancelled"),
                    ]
                },
                "can_estimate": order.status in {"accepted", "ready", "out_for_delivery"},
                "default_minutes": default_minutes,
            }
        return super().change_view(request, object_id, form_url, extra_context)


def _sum(rows, field: str, **kinds) -> int:
    return rows.filter(**kinds).aggregate(total=Sum(field))["total"] or 0


def _test_order_summary(order: Order) -> dict:
    """What cancelling this test order changes, for the confirmation page."""
    stamps = order.stamp_transactions.all()
    points = order.points_transactions.all()
    pos = getattr(order, "pos", None)
    return {
        "order": order,
        "stamps_used": -_sum(stamps, "stamps", kind="redeem"),
        "stamps_earned": _sum(stamps, "stamps", kind="earn"),
        "points_used": -_sum(points, "points", kind="redeem"),
        "points_earned": _sum(points, "points", kind__in=["earn", "welcome"]),
        "in_pos": bool(pos and pos.status == "sent"),
    }


@admin.register(BlockedCustomer)
class BlockedCustomerAdmin(admin.ModelAdmin):
    """Phone numbers and emails whose online orders are refused (fake orders)."""

    list_display = ["phone", "email", "note", "created_at"]
    search_fields = ["phone", "email", "note__unaccent"]
    fields = ["phone", "email", "note"]
