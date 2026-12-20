from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema_field
from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from apps.catalog.cart import MAX_LINES, CartProblem, Fulfilment
from apps.catalog.serializers import CartLineInputSerializer, QuotedLineSerializer

from .models import (
    Order,
    OrderDiscount,
    OrderEvent,
    OrderItem,
    OrderItemModifier,
    OrderStatus,
    PaymentMethod,
)

# --- Input: checkout -------------------------------------------------------------------


class CustomerInputSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField(
        required=False, help_text="Required for guests; logged-in customers use their account's."
    )
    phone = PhoneNumberField()


class DeliveryAddressInputSerializer(serializers.Serializer):
    street = serializers.CharField(max_length=255)
    street_number = serializers.CharField(max_length=20)
    floor = serializers.CharField(max_length=20)
    doorbell_name = serializers.CharField(max_length=100)
    city = serializers.CharField(max_length=100)
    postal_code = serializers.CharField(max_length=10)
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class CheckoutInputSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField(
        max_length=64,
        help_text="A random ID the app creates once per checkout (e.g. a UUID). Sending the "
        "same one again returns the same order instead of creating a second one.",
    )
    store = serializers.SlugField(help_text="The store's slug.")
    fulfilment = serializers.ChoiceField(choices=Fulfilment.choices)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    customer = CustomerInputSerializer()
    delivery_address = DeliveryAddressInputSerializer(
        required=False, allow_null=True, help_text="Required for delivery."
    )
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    save_address = serializers.BooleanField(
        required=False,
        default=False,
        help_text="Logged-in customers: also save the delivery address to their account.",
    )
    lines = serializers.ListField(
        child=CartLineInputSerializer(), min_length=1, max_length=MAX_LINES
    )
    coupon_code = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    use_points = serializers.BooleanField(
        required=False, default=False, help_text="Logged-in customers: pay part with points."
    )
    save_stamp_cards = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        default=list,
        max_length=20,
        help_text="Full stamp cards (program ids) to keep for later instead of using now.",
    )
    # Bot protection (see protection.py).
    turnstile_token = serializers.CharField(
        max_length=2048,
        required=False,
        allow_blank=True,
        default="",
        help_text="The Cloudflare Turnstile token the checkout page received.",
    )
    website = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
        default="",
        help_text="Leave empty: a hidden field only bots fill in.",
    )

    def validate(self, attrs: dict) -> dict:
        user = self.context["request"].user
        if not user.is_authenticated and not attrs["customer"].get("email"):
            raise serializers.ValidationError(
                {"customer": {"email": [_("This field is required.")]}}
            )
        return attrs


class CheckoutQuoteInputSerializer(serializers.Serializer):
    store = serializers.SlugField(help_text="The store's slug.")
    fulfilment = serializers.ChoiceField(choices=Fulfilment.choices)
    lines = serializers.ListField(child=CartLineInputSerializer(), max_length=MAX_LINES)
    coupon_code = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    use_points = serializers.BooleanField(
        required=False, default=False, help_text="Logged-in customers: pay part with points."
    )
    save_stamp_cards = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        default=list,
        max_length=20,
        help_text="Full stamp cards (program ids) to keep for later instead of using now.",
    )
    email = serializers.EmailField(
        required=False,
        allow_blank=True,
        default="",
        help_text="Guests: lets per-customer coupon limits be checked before checkout.",
    )


# --- Output: the checkout quote --------------------------------------------------------


class DiscountSerializer(serializers.Serializer):
    source = serializers.ChoiceField(choices=OrderDiscount.Source.choices)
    code = serializers.CharField()
    description = serializers.CharField()
    amount = serializers.DecimalField(max_digits=8, decimal_places=2)


class CouponErrorSerializer(serializers.Serializer):
    code = serializers.CharField(help_text="e.g. expired, below_minimum, login_required")
    message = serializers.CharField()


class PointsInfoSerializer(serializers.Serializer):
    balance = serializers.IntegerField(allow_null=True, help_text="null for guests.")
    balance_value = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    min_points_to_redeem = serializers.IntegerField()
    redeem_from_amount = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        allow_null=True,
        help_text="Points can be used on items from this amount (null: they can't be used).",
    )
    redeemable_points = serializers.IntegerField(help_text="0 = can't use points on this order.")
    redeemable_amount = serializers.DecimalField(max_digits=8, decimal_places=2)
    using = serializers.BooleanField()
    will_earn = serializers.IntegerField(help_text="Points added when the order is completed.")
    welcome_bonus = serializers.IntegerField()


class StampCardInfoSerializer(serializers.Serializer):
    program_id = serializers.IntegerField()
    name = serializers.CharField()
    stamps = serializers.IntegerField(allow_null=True, help_text="null for guests.")
    stamps_required = serializers.IntegerField()
    will_earn = serializers.IntegerField(help_text="Stamps added when the order is completed.")
    reward = serializers.ChoiceField(choices=["none", "applied", "saved", "no_item", "blocked"])
    reward_amount = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    reward_product = serializers.CharField(help_text="The item a full card makes free.")


class CheckoutQuoteSerializer(serializers.Serializer):
    """The cart's prices with discounts: the checkout page's summary."""

    currency = serializers.CharField()
    lines = QuotedLineSerializer(many=True)
    subtotal = serializers.DecimalField(max_digits=8, decimal_places=2)
    discounts = DiscountSerializer(many=True)
    discount_total = serializers.DecimalField(max_digits=8, decimal_places=2)
    delivery_fee = serializers.DecimalField(max_digits=8, decimal_places=2)
    total = serializers.DecimalField(max_digits=8, decimal_places=2)
    min_order_for_delivery = serializers.DecimalField(max_digits=8, decimal_places=2)
    amount_to_minimum = serializers.DecimalField(
        max_digits=8, decimal_places=2, help_text="How much more to add for delivery."
    )
    coupon_error = CouponErrorSerializer(
        allow_null=True, help_text="Why the coupon sent can't be used (null if it applies)."
    )
    points = PointsInfoSerializer(allow_null=True, help_text="null when no program is active.")
    stamp_cards = StampCardInfoSerializer(many=True, help_text="Running stamp cards.")
    problems = serializers.ListField(child=serializers.ChoiceField(choices=CartProblem.choices))
    can_checkout = serializers.BooleanField()


# --- Output: the order -------------------------------------------------------------------


class OrderStoreSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    name = serializers.CharField()
    address = serializers.CharField()
    phone = serializers.CharField()


class OrderNestedModifierSerializer(serializers.ModelSerializer):
    """An option chosen inside another one (Caramel under Syrup)."""

    modifier_id = serializers.IntegerField(read_only=True, help_text="For ordering again.")

    class Meta:
        model = OrderItemModifier
        fields = ["modifier_id", "group_name", "modifier_name", "price"]
        read_only_fields = fields


class OrderModifierSerializer(serializers.ModelSerializer):
    modifier_id = serializers.IntegerField(read_only=True, help_text="For ordering again.")
    children = serializers.SerializerMethodField()

    class Meta:
        model = OrderItemModifier
        fields = ["modifier_id", "group_name", "modifier_name", "price", "children"]
        read_only_fields = fields

    @extend_schema_field(OrderNestedModifierSerializer(many=True))
    def get_children(self, modifier: OrderItemModifier) -> list[dict]:
        # Uses the prefetched list (no extra queries): options chosen under this one.
        children = [m for m in self.context["all_modifiers"] if m.parent_id == modifier.id]
        return OrderNestedModifierSerializer(children, many=True).data


class OrderItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(read_only=True, help_text="For ordering again.")
    modifiers = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            "product_id",
            "product_name",
            "quantity",
            "unit_price",
            "line_total",
            "modifiers",
            "notes",
        ]
        read_only_fields = fields

    @extend_schema_field(OrderModifierSerializer(many=True))
    def get_modifiers(self, item: OrderItem) -> list[dict]:
        everything = list(item.modifiers.all())
        top_level = [m for m in everything if m.parent_id is None]
        return OrderModifierSerializer(
            top_level, many=True, context={"all_modifiers": everything}
        ).data


class OrderEventSerializer(serializers.ModelSerializer):
    """One step of the order's timeline (who did it is not shown to customers)."""

    class Meta:
        model = OrderEvent
        fields = ["event_type", "to_status", "estimated_at", "created_at"]
        read_only_fields = fields


class OrderDiscountSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderDiscount
        fields = ["source", "code", "description", "amount"]
        read_only_fields = fields


class OrderSerializer(serializers.ModelSerializer):
    """An order as the customer sees it (confirmation and tracking page)."""

    store = OrderStoreSerializer(read_only=True)
    status = serializers.ChoiceField(choices=OrderStatus.choices, read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    discounts = OrderDiscountSerializer(many=True, read_only=True)
    events = OrderEventSerializer(many=True, read_only=True)
    points_earned = serializers.SerializerMethodField(
        help_text="Points the order added (after it was completed), 0 if none."
    )
    stamps_earned = serializers.SerializerMethodField(
        help_text="Stamps the order added (after it was completed), 0 if none."
    )
    can_cancel = serializers.SerializerMethodField(
        help_text="The customer may cancel (only while the store hasn't accepted)."
    )

    class Meta:
        model = Order
        fields = [
            "public_id",
            "number",
            "status",
            "fulfilment",
            "store",
            "customer_name",
            "delivery_street",
            "delivery_street_number",
            "delivery_floor",
            "delivery_doorbell_name",
            "delivery_city",
            "customer_notes",
            "placed_at",
            "accept_by",
            "accepted_at",
            "estimated_at",
            "rejection_reason",
            "currency",
            "subtotal",
            "discount_total",
            "delivery_fee",
            "total",
            "payment_method",
            "items",
            "discounts",
            "events",
            "can_cancel",
            "points_earned",
            "stamps_earned",
        ]
        read_only_fields = fields

    def get_points_earned(self, order: Order) -> int:
        # Uses the prefetched rows (see selectors): earned + welcome bonus.
        return sum(
            row.points for row in order.points_transactions.all() if row.kind in ("earn", "welcome")
        )

    def get_stamps_earned(self, order: Order) -> int:
        return sum(row.stamps for row in order.stamp_transactions.all() if row.kind == "earn")

    def get_can_cancel(self, order: Order) -> bool:
        return order.status == OrderStatus.PENDING


class OrderSummarySerializer(serializers.ModelSerializer):
    """A short version of an order, for lists ("My orders", the "your order" bubble)."""

    store_name = serializers.CharField(source="store.name", read_only=True)
    status = serializers.ChoiceField(choices=OrderStatus.choices, read_only=True)
    item_names = serializers.SerializerMethodField(help_text='e.g. ["2 × Φρέντο Εσπρέσο"]')

    class Meta:
        model = Order
        fields = [
            "public_id",
            "number",
            "status",
            "fulfilment",
            "store_name",
            "placed_at",
            "estimated_at",
            "updated_at",
            "currency",
            "total",
            "item_names",
        ]
        read_only_fields = fields

    def get_item_names(self, order: Order) -> list[str]:
        return [f"{item.quantity} × {item.product_name}" for item in order.items.all()]


class RecentOrdersQuerySerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField(), required=False, max_length=10)


class CheckoutLineErrorSerializer(serializers.Serializer):
    index = serializers.IntegerField(help_text="Position of the line in the request.")
    code = serializers.CharField()
    message = serializers.CharField()


class CheckoutErrorSerializer(serializers.Serializer):
    """Why an order couldn't be placed."""

    code = serializers.CharField(help_text="e.g. cart_not_orderable, outside_delivery_zone")
    detail = serializers.CharField(help_text="A message to show the customer.")
    problems = serializers.ListField(child=serializers.CharField())
    lines = CheckoutLineErrorSerializer(many=True)
