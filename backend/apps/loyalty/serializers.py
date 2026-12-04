from rest_framework import serializers

from .models import PointsProgram, PointsRule, PointsTransaction


class PointsRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = PointsRule
        fields = ["name", "points_per_item"]
        read_only_fields = fields


class ProgramSerializer(serializers.ModelSerializer):
    """The active scheme, so the app can explain it ("1 point per €1, 100 points = €5")."""

    item_rules = PointsRuleSerializer(many=True, read_only=True)

    class Meta:
        model = PointsProgram
        fields = [
            "points_per_euro",
            "points_per_order",
            "welcome_bonus_points",
            "reward_points",
            "reward_value",
            "redeem_in_steps",
            "min_points_to_redeem",
            "max_redeem_percent",
            "expire_after_inactive_months",
            "item_rules",
        ]
        read_only_fields = fields


class PointsTransactionSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.number", allow_null=True, read_only=True)
    order_public_id = serializers.UUIDField(
        source="order.public_id", allow_null=True, read_only=True
    )

    class Meta:
        model = PointsTransaction
        fields = ["kind", "points", "order_number", "order_public_id", "note", "created_at"]
        read_only_fields = fields


class MyPointsSerializer(serializers.Serializer):
    program = ProgramSerializer(allow_null=True, help_text="null when no program is active.")
    balance = serializers.IntegerField()
    balance_value = serializers.DecimalField(max_digits=8, decimal_places=2)
    member_code = serializers.CharField(help_text="Shown as a QR code (in-store use, later).")
    expires_on = serializers.DateTimeField(
        allow_null=True, help_text="When the balance expires without a new order."
    )
    history = PointsTransactionSerializer(many=True, help_text="The latest 20 changes.")
