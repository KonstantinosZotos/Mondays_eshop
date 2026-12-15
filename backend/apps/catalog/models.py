"""
The catalog: what we sell, at what price in which store, and with which options.

- Category, Product: the menu, managed by HQ. Names and descriptions are
  translated (see translation.py).
- Catalogue: a price list. Each store uses exactly one catalogue; a product
  that isn't in a store's catalogue isn't sold there.
- ModifierGroup, Modifier: product options ("Milk": fresh, oat...). Groups are
  reusable across products, and a modifier can open a nested group
  ("Syrup" -> "Syrup flavour"), one level deep.
- Store...Availability: store staff mark items out of stock until a moment,
  usually the end of the day. Kept apart from prices so staff never touch prices.

Every list HQ arranges has a `sort_order` (smaller first). Admin lets HQ type
the number or drag rows into place.
"""

from datetime import datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel
from apps.core.validators import image_validators
from apps.stores.models import Store


class VatRate(models.IntegerChoices):
    """Greek VAT rates, printed on receipts by xqpos."""

    SUPER_REDUCED = 6, "6%"
    REDUCED = 13, "13%"
    STANDARD = 24, "24%"


def price_field(verbose_name: str, **kwargs) -> models.DecimalField:
    """Money is always a Decimal with 2 decimals (never a float: 0.1 + 0.2 != 0.3)."""
    return models.DecimalField(
        verbose_name,
        max_digits=8,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
        **kwargs,
    )


def sort_order_field() -> models.PositiveIntegerField:
    return models.PositiveIntegerField(
        _("sort order"), default=0, db_index=True, help_text=_("Smaller numbers come first.")
    )


# --- Menu ----------------------------------------------------------------------------


class Category(TimeStampedModel):
    name = models.CharField(_("name"), max_length=100)
    slug = models.SlugField(_("slug"), unique=True)
    image = models.ImageField(
        _("image"), upload_to="catalog/categories/", blank=True, validators=image_validators
    )
    sort_order = sort_order_field()
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("category")
        verbose_name_plural = _("categories")
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return self.name


class Product(TimeStampedModel):
    sku = models.CharField(
        _("xqpos ID"),
        max_length=50,
        unique=True,
        help_text=_("The item's ID in xqpos. Orders are sent to xqpos with this code."),
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,  # a category with products can't be deleted
        related_name="products",
        verbose_name=_("category"),
    )
    name = models.CharField(_("name"), max_length=150)
    description = models.TextField(_("description"), blank=True)
    image = models.ImageField(
        _("image"), upload_to="catalog/products/", blank=True, validators=image_validators
    )
    vat_rate = models.PositiveSmallIntegerField(
        _("VAT rate"),
        choices=VatRate.choices,
        help_text=_("Its modifiers (extras) are taxed at the same rate."),
    )
    includes_environmental_tax = models.BooleanField(
        _("environmental tax"),
        default=False,
        help_text=_(
            "Tick if the item carries the environmental tax (€0.10). The price here already "
            "includes it. xqpos adds the tax by itself, so it is taken off the price sent "
            "to xqpos."
        ),
    )
    modifier_groups = models.ManyToManyField(
        "ModifierGroup",
        through="ProductModifierGroup",
        related_name="products",
        verbose_name=_("modifier groups"),
    )
    sort_order = sort_order_field()
    is_active = models.BooleanField(
        _("active"), default=True, help_text=_("Inactive products are hidden in every store.")
    )

    class Meta:
        verbose_name = _("product")
        verbose_name_plural = _("products")
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return f"{self.name} ({self.sku})"


# --- Catalogues (price lists) ----------------------------------------------------------


class Catalogue(TimeStampedModel):
    name = models.CharField(_("name"), max_length=100, help_text=_("e.g. Greece"))
    currency = models.CharField(_("currency"), max_length=3, default="EUR")
    stores = models.ManyToManyField(
        Store, through="CatalogueStore", related_name="+", verbose_name=_("stores")
    )
    is_active = models.BooleanField(
        _("active"), default=True, help_text=_("Stores with an inactive catalogue sell nothing.")
    )

    class Meta:
        verbose_name = _("catalogue")
        verbose_name_plural = _("catalogues")
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class CatalogueStore(models.Model):
    """A store uses exactly one catalogue (the store is unique here)."""

    catalogue = models.ForeignKey(
        Catalogue, on_delete=models.CASCADE, related_name="store_links", verbose_name=_("catalogue")
    )
    store = models.OneToOneField(
        Store,
        on_delete=models.CASCADE,
        related_name="catalogue_link",
        verbose_name=_("store"),
        error_messages={"unique": _("This store already uses another catalogue.")},
    )

    class Meta:
        verbose_name = _("store using this catalogue")
        verbose_name_plural = _("stores using this catalogue")

    def __str__(self) -> str:
        return f"{self.store} → {self.catalogue}"


class CatalogueProduct(TimeStampedModel):
    """The price of a product in a catalogue."""

    catalogue = models.ForeignKey(
        Catalogue, on_delete=models.CASCADE, related_name="products", verbose_name=_("catalogue")
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="catalogue_prices",
        verbose_name=_("product"),
    )
    price = price_field(_("price"))
    is_available = models.BooleanField(
        _("available"),
        default=True,
        help_text=_("Untick to stop selling it in this catalogue's stores, keeping the price."),
    )

    class Meta:
        verbose_name = _("product price")
        verbose_name_plural = _("product prices")
        constraints = [
            models.UniqueConstraint(
                fields=["catalogue", "product"],
                name="catalog_unique_catalogue_product",
                violation_error_message=_("This product is already in the catalogue."),
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product} @ {self.catalogue}: {self.price}"


# --- Modifiers (product options) ------------------------------------------------------


class ModifierGroup(TimeStampedModel):
    name = models.CharField(_("name"), max_length=100, help_text=_("Shown to customers: Milk"))
    internal_name = models.CharField(
        _("internal name"),
        max_length=100,
        unique=True,
        help_text=_("Only shown in admin, to tell similar groups apart: Milk (coffees)"),
    )
    import_code = models.CharField(
        _("import code"),
        max_length=30,
        blank=True,
        help_text=_(
            "Set by the menu import (woofood:150), which finds the group again by it. "
            "Leave it as it is."
        ),
    )
    min_choices = models.PositiveSmallIntegerField(
        _("minimum choices"), default=0, help_text=_("0 = optional, 1 or more = required.")
    )
    max_choices = models.PositiveSmallIntegerField(
        _("maximum choices"), default=1, help_text=_("1 = pick one, 3 = up to three.")
    )

    class Meta:
        verbose_name = _("modifier group")
        verbose_name_plural = _("modifier groups")
        ordering = ["internal_name"]
        constraints = [
            models.CheckConstraint(
                condition=Q(max_choices__gte=1) & Q(max_choices__gte=F("min_choices")),
                name="catalog_modifier_group_valid_choices",
                violation_error_message=_(
                    "Maximum choices must be at least 1 and not less than the minimum."
                ),
            ),
            models.UniqueConstraint(
                fields=["import_code"],
                condition=~Q(import_code=""),
                name="catalog_modifier_group_unique_import_code",
            ),
        ]

    def __str__(self) -> str:
        return self.internal_name


class Modifier(TimeStampedModel):
    group = models.ForeignKey(
        ModifierGroup,
        on_delete=models.CASCADE,
        related_name="modifiers",
        verbose_name=_("group"),
    )
    name = models.CharField(_("name"), max_length=100)
    sku = models.CharField(
        _("xqpos ID"),
        max_length=50,
        blank=True,
        help_text=_("Only if xqpos has this extra as an item of its own."),
    )
    price = price_field(
        _("price"),
        default=Decimal("0.00"),
        help_text=_("Extra charge. Catalogues can override it."),
    )
    is_default = models.BooleanField(_("pre-selected"), default=False)
    child_groups = models.ManyToManyField(
        ModifierGroup,
        through="ModifierChildGroup",
        related_name="parent_modifiers",
        verbose_name=_("opens groups"),
    )
    sort_order = sort_order_field()
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("modifier")
        verbose_name_plural = _("modifiers")
        ordering = ["sort_order", "id"]

    def __str__(self) -> str:
        return f"{self.group.internal_name}: {self.name}"


class ProductModifierGroup(models.Model):
    """A modifier group offered on a product, in order."""

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="modifier_group_links",
        verbose_name=_("product"),
    )
    modifier_group = models.ForeignKey(
        ModifierGroup,
        on_delete=models.CASCADE,
        related_name="product_links",
        verbose_name=_("modifier group"),
    )
    sort_order = sort_order_field()

    class Meta:
        verbose_name = _("modifier group of the product")
        verbose_name_plural = _("modifier groups of the product")
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "modifier_group"],
                name="catalog_unique_product_modifier_group",
                violation_error_message=_("This group is already on the product."),
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product} → {self.modifier_group}"


class ModifierChildGroup(models.Model):
    """Choosing `modifier` opens `child_group` (Syrup -> Syrup flavour)."""

    modifier = models.ForeignKey(
        Modifier,
        on_delete=models.CASCADE,
        related_name="child_group_links",
        verbose_name=_("modifier"),
    )
    child_group = models.ForeignKey(
        ModifierGroup,
        on_delete=models.CASCADE,
        related_name="parent_links",
        verbose_name=_("opens group"),
    )
    sort_order = sort_order_field()

    class Meta:
        verbose_name = _("nested group")
        verbose_name_plural = _("nested groups")
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["modifier", "child_group"],
                name="catalog_unique_modifier_child_group",
                violation_error_message=_("This modifier already opens that group."),
            ),
        ]

    def __str__(self) -> str:
        return f"{self.modifier} → {self.child_group}"

    def clean(self) -> None:
        """Nesting is one level deep: a nested group's options can't open more groups."""
        if not (self.modifier_id and self.child_group_id):
            return
        parent_group_id = self.modifier.group_id
        if self.child_group_id == parent_group_id:
            raise ValidationError(_("A modifier can't open its own group."))
        if ModifierChildGroup.objects.filter(modifier__group_id=self.child_group_id).exists():
            raise ValidationError(
                _("That group's options open groups of their own. Only one level of nesting.")
            )
        if ModifierChildGroup.objects.filter(child_group_id=parent_group_id).exists():
            raise ValidationError(
                _("This modifier's group is itself nested. Only one level of nesting.")
            )


# --- Out of stock (store staff) --------------------------------------------------------


def out_of_stock_at(at: datetime) -> Q:
    """
    Availability rows that are out of stock at `at`: those "until" a later
    moment, and those with no end (out of stock until staff turn them back on).
    """
    return Q(unavailable_until__isnull=True) | Q(unavailable_until__gt=at)


class StoreProductAvailability(TimeStampedModel):
    """
    A product is out of stock in a store until `unavailable_until`, or, when
    that is empty, until the store turns it back on.
    """

    store = models.ForeignKey(
        Store,
        on_delete=models.CASCADE,
        related_name="unavailable_products",
        verbose_name=_("store"),
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="store_unavailability",
        verbose_name=_("product"),
    )
    unavailable_until = models.DateTimeField(
        _("out of stock until"),
        null=True,
        blank=True,
        help_text=_("Empty: out of stock until the store turns it back on."),
    )

    class Meta:
        verbose_name = _("out-of-stock product")
        verbose_name_plural = _("out-of-stock products")
        ordering = ["store", "product"]
        constraints = [
            models.UniqueConstraint(
                fields=["store", "product"], name="catalog_unique_store_product_availability"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product} @ {self.store}"


class StoreModifierAvailability(TimeStampedModel):
    """
    A modifier is out of stock in a store (oat milk ran out) until
    `unavailable_until`, or, when that is empty, until the store turns it back on.
    """

    store = models.ForeignKey(
        Store,
        on_delete=models.CASCADE,
        related_name="unavailable_modifiers",
        verbose_name=_("store"),
    )
    modifier = models.ForeignKey(
        Modifier,
        on_delete=models.CASCADE,
        related_name="store_unavailability",
        verbose_name=_("modifier"),
    )
    unavailable_until = models.DateTimeField(
        _("out of stock until"),
        null=True,
        blank=True,
        help_text=_("Empty: out of stock until the store turns it back on."),
    )

    class Meta:
        verbose_name = _("out-of-stock modifier")
        verbose_name_plural = _("out-of-stock modifiers")
        ordering = ["store", "modifier"]
        constraints = [
            models.UniqueConstraint(
                fields=["store", "modifier"], name="catalog_unique_store_modifier_availability"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.modifier} @ {self.store}"


class CatalogueModifierPrice(models.Model):
    """Replaces a modifier's default price in one catalogue (e.g. +€0.60 abroad)."""

    catalogue = models.ForeignKey(
        Catalogue,
        on_delete=models.CASCADE,
        related_name="modifier_prices",
        verbose_name=_("catalogue"),
    )
    modifier = models.ForeignKey(
        Modifier,
        on_delete=models.CASCADE,
        related_name="catalogue_prices",
        verbose_name=_("modifier"),
    )
    price = price_field(_("price"))

    class Meta:
        verbose_name = _("modifier price")
        verbose_name_plural = _("modifier prices")
        constraints = [
            models.UniqueConstraint(
                fields=["catalogue", "modifier"],
                name="catalog_unique_catalogue_modifier_price",
                violation_error_message=_("This modifier already has a price in the catalogue."),
            ),
        ]

    def __str__(self) -> str:
        return f"{self.modifier} @ {self.catalogue}: {self.price}"
