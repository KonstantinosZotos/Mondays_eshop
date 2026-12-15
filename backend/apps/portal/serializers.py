from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.orders import workflow
from apps.orders.models import Order, OrderStatus
from apps.orders.serializers import OrderDiscountSerializer, OrderItemSerializer
from apps.stores.models import Store
from apps.stores.selectors import StoreState, store_status
from apps.xqpos.models import PosOrder
from apps.xqpos.services import can_retry

# Portal action name -> the status it moves the order to.
ACTION_STATUS = {
    "accept": OrderStatus.ACCEPTED,
    "reject": OrderStatus.REJECTED,
    "ready": OrderStatus.READY,
    "out_for_delivery": OrderStatus.OUT_FOR_DELIVERY,
    "complete": OrderStatus.COMPLETED,
    "cancel": OrderStatus.CANCELLED,
}
ACTIONS = [*ACTION_STATUS, "estimate", "pos_retry"]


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
            "auto_accept",
            "sends_to_xqpos",
        ]
        read_only_fields = fields

    def get_status(self, store: Store) -> StoreState:
        return store_status(store).state


class PosSerializer(serializers.Serializer):
    """Sending the order to the store's xqpos POS (only for stores that send)."""

    status = serializers.ChoiceField(choices=PosOrder.Status.choices)
    error = serializers.CharField(
        help_text="failed: what went wrong; manual: the products xqpos can't take yet."
    )
    xqpos_number = serializers.CharField(help_text="The POS's number for the order.")
    can_retry = serializers.SerializerMethodField()

    def get_can_retry(self, pos: PosOrder) -> bool:
        return can_retry(pos)


class PortalOrderSerializer(serializers.ModelSerializer):
    """An order as staff need it: customer contact, address and what they can do next."""

    items = OrderItemSerializer(many=True, read_only=True)
    discounts = OrderDiscountSerializer(many=True, read_only=True)
    actions = serializers.SerializerMethodField(help_text="What staff can do with it now.")
    pos = serializers.SerializerMethodField()
    auto_accepted = serializers.SerializerMethodField(
        help_text="Accepted automatically (the store accepts orders by itself)."
    )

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
            "pos",
            "auto_accepted",
        ]
        read_only_fields = fields

    def get_auto_accepted(self, order: Order) -> bool:
        return getattr(order, "auto_accepted", False)  # annotated by selectors.board_orders

    @extend_schema_field(PosSerializer(allow_null=True))
    def get_pos(self, order: Order) -> dict | None:
        pos = getattr(order, "pos", None)  # no row: the store doesn't send this order
        return PosSerializer(pos).data if pos else None

    @extend_schema_field(serializers.ListField(child=serializers.ChoiceField(choices=ACTIONS)))
    def get_actions(self, order: Order) -> list[str]:
        allowed = [name for name, to in ACTION_STATUS.items() if workflow.can_change(order, to)]
        if order.status in {OrderStatus.ACCEPTED, OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY}:
            allowed.append("estimate")
        pos = getattr(order, "pos", None)
        if pos and can_retry(pos):
            allowed.append("pos_retry")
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


class AutoAcceptInputSerializer(serializers.Serializer):
    enabled = serializers.BooleanField(help_text="Accept new orders automatically (or stop).")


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
    out_of_stock = serializers.BooleanField()
    unavailable_until = serializers.DateTimeField(
        allow_null=True,
        help_text="When it comes back by itself; null while out of stock = until reactivated.",
    )


class StockSectionSerializer(serializers.Serializer):
    name = serializers.CharField()
    items = StockItemSerializer(many=True)


class StockSerializer(serializers.Serializer):
    products = StockSectionSerializer(many=True)
    modifiers = StockSectionSerializer(many=True)
    closes_at = serializers.DateTimeField(
        allow_null=True, help_text="When “until closing” ends today (shown on the button)."
    )


class AvailabilityInputSerializer(serializers.Serializer):
    available = serializers.BooleanField(help_text="false = out of stock; true = back in stock.")
    until = serializers.ChoiceField(
        choices=["closing", "reactivated"],
        default="closing",
        help_text="When out of stock: until the store closes today, or until turned back on.",
    )
