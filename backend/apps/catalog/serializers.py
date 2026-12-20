"""
Output of the menu API. The menu is built from plain Python objects
(selectors.Menu), so these are plain Serializers, not ModelSerializers.

Nested groups are their own serializer (without further nesting) because the
tree is at most two levels deep.
"""

from rest_framework import serializers

from .cart import LINE_NOTES_MAX_LENGTH, MAX_LINES, CartLine, CartProblem, Fulfilment
from .pricing import MAX_QUANTITY, ModifierChoice


class MenuOptionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    price = serializers.DecimalField(max_digits=8, decimal_places=2, help_text="Extra charge.")
    is_default = serializers.BooleanField(help_text="Pre-select it.")
    is_available = serializers.BooleanField(help_text="False = out of stock: show greyed out.")


class MenuNestedGroupSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    min_choices = serializers.IntegerField()
    max_choices = serializers.IntegerField()
    modifiers = MenuOptionSerializer(many=True)


class MenuModifierSerializer(MenuOptionSerializer):
    groups = MenuNestedGroupSerializer(
        many=True, help_text="Groups that open when this modifier is chosen."
    )


class MenuGroupSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    min_choices = serializers.IntegerField(help_text="0 = optional.")
    max_choices = serializers.IntegerField()
    modifiers = MenuModifierSerializer(many=True)


class MenuProductSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    description = serializers.CharField()
    image = serializers.ImageField(allow_null=True)
    price = serializers.DecimalField(max_digits=8, decimal_places=2)
    is_available = serializers.BooleanField(help_text="False = out of stock: show greyed out.")
    modifier_groups = MenuGroupSerializer(many=True)


class MenuCategorySerializer(serializers.Serializer):
    slug = serializers.SlugField()
    name = serializers.CharField()
    image = serializers.ImageField(allow_null=True)
    products = MenuProductSerializer(many=True)


class MenuSerializer(serializers.Serializer):
    store = serializers.SlugField(source="store_slug")
    currency = serializers.CharField()
    categories = MenuCategorySerializer(many=True)


# --- Cart quote ------------------------------------------------------------------------


class NestedModifierChoiceInputSerializer(serializers.Serializer):
    modifier_id = serializers.IntegerField()
    children = serializers.ListField(
        child=serializers.DictField(),
        default=list,
        max_length=0,
        help_text="Always empty: nesting is one level deep.",
    )


class ModifierChoiceInputSerializer(serializers.Serializer):
    modifier_id = serializers.IntegerField()
    children = NestedModifierChoiceInputSerializer(
        many=True, default=list, help_text="Choices in the groups this modifier opens."
    )


class CartLineInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY)
    choices = ModifierChoiceInputSerializer(many=True, default=list)
    notes = serializers.CharField(
        max_length=LINE_NOTES_MAX_LENGTH,
        required=False,
        allow_blank=True,
        default="",
        help_text='The customer\'s note for this product (e.g. "no ice").',
    )


class CartQuoteInputSerializer(serializers.Serializer):
    fulfilment = serializers.ChoiceField(choices=Fulfilment.choices)
    lines = serializers.ListField(child=CartLineInputSerializer(), max_length=MAX_LINES)

    def to_cart_lines(self) -> list[CartLine]:
        return to_cart_lines(self.validated_data["lines"])


def to_cart_lines(lines: list[dict]) -> list[CartLine]:
    """Validated cart lines (CartLineInputSerializer data) as catalog.cart.CartLine objects."""

    def choice(data: dict) -> ModifierChoice:
        return ModifierChoice(
            modifier_id=data["modifier_id"],
            children=tuple(choice(child) for child in data.get("children", [])),
        )

    return [
        CartLine(
            product_id=line["product_id"],
            quantity=line["quantity"],
            choices=tuple(choice(c) for c in line["choices"]),
            notes=line.get("notes", ""),
        )
        for line in lines
    ]


class QuotedLineSerializer(serializers.Serializer):
    index = serializers.IntegerField(help_text="Position of the line in the request.")
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField()
    # None when the line can't be ordered. read_only marks them always present in the schema.
    name = serializers.CharField(
        source="priced.name", allow_null=True, default=None, read_only=True
    )
    unit_price = serializers.DecimalField(
        source="priced.unit_price",
        max_digits=8,
        decimal_places=2,
        allow_null=True,
        default=None,
        read_only=True,
    )
    total = serializers.DecimalField(
        source="priced.total",
        max_digits=8,
        decimal_places=2,
        allow_null=True,
        default=None,
        read_only=True,
    )
    error_code = serializers.CharField(
        allow_null=True, help_text="Set when the line can't be ordered, e.g. product_unavailable."
    )
    error_message = serializers.CharField(allow_null=True)


class CartQuoteSerializer(serializers.Serializer):
    currency = serializers.CharField()
    lines = QuotedLineSerializer(many=True)
    subtotal = serializers.DecimalField(max_digits=8, decimal_places=2)
    delivery_fee = serializers.DecimalField(max_digits=8, decimal_places=2)
    total = serializers.DecimalField(max_digits=8, decimal_places=2)
    min_order_for_delivery = serializers.DecimalField(max_digits=8, decimal_places=2)
    amount_to_minimum = serializers.DecimalField(
        max_digits=8, decimal_places=2, help_text="How much more to add for delivery."
    )
    problems = serializers.ListField(child=serializers.ChoiceField(choices=CartProblem.choices))
    can_checkout = serializers.BooleanField()
