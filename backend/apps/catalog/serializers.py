"""
Output of the menu API. The menu is built from plain Python objects
(selectors.Menu), so these are plain Serializers, not ModelSerializers.

Nested groups are their own serializer (without further nesting) because the
tree is at most two levels deep.
"""

from rest_framework import serializers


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
