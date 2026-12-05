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


class MyStampCardSerializer(serializers.Serializer):
    program_id = serializers.IntegerField()
    name = serializers.CharField()
    stamps = serializers.IntegerField()
    stamps_required = serializers.IntegerField()
    rewards = serializers.ListField(
        child=serializers.CharField(), help_text='What can be free, e.g. ["Καφέδες"].'
    )
    valid_until = serializers.DateTimeField(allow_null=True)
    expires_on = serializers.DateTimeField(
        allow_null=True, help_text="When the stamps expire without a new one."
    )


class StampCardSchemeSerializer(serializers.Serializer):
    name = serializers.CharField()
    stamps_required = serializers.IntegerField(help_text="Stamps for one free item.")
    stamps_per_item = serializers.IntegerField()
    earn_with = serializers.ListField(
        child=serializers.CharField(), help_text='What earns stamps, e.g. ["Καφέδες"].'
    )
    rewards = serializers.ListField(
        child=serializers.CharField(), help_text='What can be free, e.g. ["Καφέδες"].'
    )


class LoyaltyInfoSerializer(serializers.Serializer):
    """The active schemes, for anyone (the marketing site explains them)."""

    program = ProgramSerializer(allow_null=True, help_text="null when no points scheme is active.")
    stamp_cards = StampCardSchemeSerializer(many=True)


class MyPointsSerializer(serializers.Serializer):
    program = ProgramSerializer(allow_null=True, help_text="null when no program is active.")
    balance = serializers.IntegerField()
    balance_value = serializers.DecimalField(
        max_digits=8, decimal_places=2, help_text="What the balance can be spent as now."
    )
    member_code = serializers.CharField(help_text="Shown as a QR code (in-store use, later).")
    expires_on = serializers.DateTimeField(
        allow_null=True, help_text="When the balance expires without a new order."
    )
    points_to_next_reward = serializers.IntegerField(
        allow_null=True, help_text='"30 more for €2.00" (null when points aren\'t used in steps).'
    )
    history = PointsTransactionSerializer(many=True, help_text="The latest 3 changes.")
    history_count = serializers.IntegerField(help_text="All changes (see me/history/).")
    stamp_cards = MyStampCardSerializer(many=True, help_text="Running stamp cards.")
