from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.orders import workflow
from apps.orders.models import Order, OrderStatus
from apps.orders.serializers import OrderDiscountSerializer, OrderItemSerializer
from apps.stores.models import Store
from apps.stores.selectors import StoreState, store_status

# Portal action name -> the status it moves the order to.
ACTION_STATUS = {
    "accept": OrderStatus.ACCEPTED,
    "reject": OrderStatus.REJECTED,
    "ready": OrderStatus.READY,
    "out_for_delivery": OrderStatus.OUT_FOR_DELIVERY,
    "complete": OrderStatus.COMPLETED,
    "cancel": OrderStatus.CANCELLED,
}
ACTIONS = [*ACTION_STATUS, "estimate"]


class PortalStoreSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()

    class Meta:
        model = Store
        fields = [
            "slug",
            "name",
            "address",
            "phone",
            "status",
            "paused_until",
            "offers_pickup",
            "offers_delivery",
            "default_pickup_minutes",
            "default_delivery_minutes",
        ]
        read_only_fields = fields

    def get_status(self, store: Store) -> StoreState:
        return store_status(store).state


class PortalOrderSerializer(serializers.ModelSerializer):
    """An order as staff need it: customer contact, address and what they can do next."""

    items = OrderItemSerializer(many=True, read_only=True)
    discounts = OrderDiscountSerializer(many=True, read_only=True)
    actions = serializers.SerializerMethodField(help_text="What staff can do with it now.")

    class Meta:
        model = Order
        fields = [
            "public_id",
            "number",
            "status",
            "fulfilment",
            "customer_name",
            "customer_phone",
            "delivery_street",
            "delivery_street_number",
            "delivery_floor",
            "delivery_doorbell_name",
            "delivery_city",
            "delivery_postal_code",
            "delivery_notes",
            "customer_notes",
            "placed_at",
            "accept_by",
            "accepted_at",
            "estimated_at",
            "rejection_reason",
            "subtotal",
            "discount_total",
            "delivery_fee",
            "total",
            "payment_method",
            "items",
            "discounts",
            "actions",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.ListField(child=serializers.ChoiceField(choices=ACTIONS)))
    def get_actions(self, order: Order) -> list[str]:
        allowed = [name for name, to in ACTION_STATUS.items() if workflow.can_change(order, to)]
        if order.status in {OrderStatus.ACCEPTED, OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY}:
            allowed.append("estimate")
        return allowed


class BoardSerializer(serializers.Serializer):
    server_time = serializers.DateTimeField(
        help_text="The server's clock, so countdowns are right even if the device's clock isn't."
    )
    store = PortalStoreSerializer()
    orders = PortalOrderSerializer(many=True)


class OrderActionInputSerializer(serializers.Serializer):
    minutes = serializers.IntegerField(
        required=False, min_value=1, max_value=240, help_text="accept, estimate"
    )
    reason = serializers.CharField(
        required=False, allow_blank=True, max_length=200, default="", help_text="reject, cancel"
    )


class PauseInputSerializer(serializers.Serializer):
    minutes = serializers.IntegerField(
        min_value=1, max_value=240, allow_null=True, help_text="Empty = until closing."
    )


class FulfilmentInputSerializer(serializers.Serializer):
    pickup = serializers.BooleanField(required=False, help_text="Open (true) or close pickup.")
    delivery = serializers.BooleanField(required=False, help_text="Open (true) or close delivery.")

    def validate(self, data):
        if not data:
            raise serializers.ValidationError("Send pickup, delivery or both.")
        return data


class StockItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    unavailable_until = serializers.DateTimeField(allow_null=True)


class StockSectionSerializer(serializers.Serializer):
    name = serializers.CharField()
    items = StockItemSerializer(many=True)


class StockSerializer(serializers.Serializer):
    products = StockSectionSerializer(many=True)
    modifiers = StockSectionSerializer(many=True)


class AvailabilityInputSerializer(serializers.Serializer):
    available = serializers.BooleanField(
        help_text="false = out of stock until the store closes today; true = back in stock."
    )
