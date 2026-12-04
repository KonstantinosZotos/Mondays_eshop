"""Small helpers that create catalog test data with sensible defaults."""

from dataclasses import dataclass
from decimal import Decimal
from itertools import count

from apps.catalog.models import (
    Catalogue,
    CatalogueProduct,
    CatalogueStore,
    Category,
    Modifier,
    ModifierChildGroup,
    ModifierGroup,
    Product,
    ProductModifierGroup,
)
from apps.stores.models import Store

_numbers = count(1)


def make_category(**fields) -> Category:
    number = next(_numbers)
    fields.setdefault("slug", f"category-{number}")
    fields.setdefault("name_el", f"Κατηγορία {number}")
    fields.setdefault("name_en", f"Category {number}")
    return Category.objects.create(**fields)


def make_product(*, category: Category | None = None, **fields) -> Product:
    number = next(_numbers)
    fields.setdefault("sku", f"SKU-{number}")
    fields.setdefault("name_el", f"Προϊόν {number}")
    fields.setdefault("name_en", f"Product {number}")
    fields.setdefault("vat_rate", 13)
    return Product.objects.create(category=category or make_category(), **fields)


def make_catalogue(*, stores: list[Store] = (), **fields) -> Catalogue:
    catalogue = Catalogue.objects.create(name=fields.pop("name", "Greece"), **fields)
    for store in stores:
        CatalogueStore.objects.create(catalogue=catalogue, store=store)
    return catalogue


def set_price(catalogue: Catalogue, product: Product, price: str, **fields) -> CatalogueProduct:
    return CatalogueProduct.objects.create(
        catalogue=catalogue, product=product, price=Decimal(price), **fields
    )


def make_group(
    internal_name: str, *, min_choices: int = 0, max_choices: int = 1, options=(), **fields
) -> ModifierGroup:
    """options: (English name, price) pairs, e.g. [("Oat milk", "0.40")]."""
    group = ModifierGroup.objects.create(
        internal_name=internal_name,
        name_el=fields.pop("name_el", internal_name),
        name_en=fields.pop("name_en", internal_name),
        min_choices=min_choices,
        max_choices=max_choices,
        **fields,
    )
    for order, (name, price) in enumerate(options, start=1):
        Modifier.objects.create(
            group=group, name_el=name, name_en=name, price=Decimal(price), sort_order=order
        )
    return group


def attach(product: Product, *groups: ModifierGroup) -> None:
    for order, group in enumerate(groups, start=1):
        ProductModifierGroup.objects.create(product=product, modifier_group=group, sort_order=order)


def nest(modifier: Modifier, group: ModifierGroup) -> ModifierChildGroup:
    return ModifierChildGroup.objects.create(modifier=modifier, child_group=group)


@dataclass
class Freddo:
    """The Freddo Espresso example from docs/architecture/database-design.md."""

    store: Store
    catalogue: Catalogue
    product: Product
    sugar: ModifierGroup
    milk: ModifierGroup
    extras: ModifierGroup
    flavour: ModifierGroup

    def option(self, name: str) -> Modifier:
        return Modifier.objects.get(name_en=name)


def make_freddo(store: Store) -> Freddo:
    """
    Freddo Espresso €3.00
    ├── Sugar (exactly 1): No sugar, Medium, Sweet
    ├── Milk (optional, max 1): Fresh milk, Oat milk +0.40
    └── Extras (up to 3): Extra shot +0.50, Syrup +0.30
                          └── Syrup flavour (exactly 1): Caramel, Vanilla
    """
    catalogue = make_catalogue(stores=[store])
    product = make_product(sku="FREDDO", name_el="Φρέντο Εσπρέσο", name_en="Freddo Espresso")
    set_price(catalogue, product, "3.00")

    sugar = make_group(
        "Sugar",
        min_choices=1,
        max_choices=1,
        options=[("No sugar", "0"), ("Medium", "0"), ("Sweet", "0")],
    )
    milk = make_group("Milk", options=[("Fresh milk", "0"), ("Oat milk", "0.40")])
    extras = make_group(
        "Extras", max_choices=3, options=[("Extra shot", "0.50"), ("Syrup", "0.30")]
    )
    flavour = make_group(
        "Syrup flavour", min_choices=1, max_choices=1, options=[("Caramel", "0"), ("Vanilla", "0")]
    )
    attach(product, sugar, milk, extras)
    nest(Modifier.objects.get(name_en="Syrup"), flavour)
    return Freddo(store, catalogue, product, sugar, milk, extras, flavour)
