"""
Read-only queries of the catalog: the menu of a store.

store_menu() is the single answer to "what can a customer order in this store,
at what price?". The menu API shows it, and the price calculation (pricing.py)
checks orders against it, so the two can never disagree.

It loads everything in a fixed number of queries (8), however big the
menu is, and assembles the tree in Python:

    Menu -> categories -> products -> modifier groups -> modifiers
                                                           -> nested groups -> modifiers
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from django.db.models.fields.files import ImageFieldFile
from django.utils import timezone

from apps.stores.hours import end_of_business_day
from apps.stores.models import Store

from .models import (
    Catalogue,
    CatalogueModifierPrice,
    CatalogueProduct,
    CatalogueStore,
    Modifier,
    ModifierChildGroup,
    ModifierGroup,
    ProductModifierGroup,
    StoreModifierAvailability,
    StoreProductAvailability,
    out_of_stock_at,
)

# --- The menu, as plain Python objects -------------------------------------------------


@dataclass
class MenuModifier:
    id: int
    name: str
    sku: str
    price: Decimal  # the catalogue's price if it overrides the default
    is_default: bool
    is_available: bool  # False = out of stock: shown greyed out, can't be chosen
    groups: list["MenuGroup"] = field(default_factory=list)  # nested groups it opens


@dataclass
class MenuGroup:
    id: int
    name: str
    min_choices: int
    max_choices: int
    modifiers: list[MenuModifier]

    @property
    def can_be_satisfied(self) -> bool:
        """False if fewer options are in stock than the group requires."""
        return sum(m.is_available for m in self.modifiers) >= self.min_choices


@dataclass
class MenuProduct:
    id: int
    sku: str
    name: str
    description: str
    image: ImageFieldFile
    price: Decimal
    vat_rate: int
    is_available: bool  # False = out of stock: shown greyed out, can't be ordered
    modifier_groups: list[MenuGroup]


@dataclass
class MenuCategory:
    slug: str
    name: str
    image: ImageFieldFile
    products: list[MenuProduct]


@dataclass
class Menu:
    store_slug: str
    currency: str
    categories: list[MenuCategory]

    def product(self, product_id: int) -> MenuProduct | None:
        for category in self.categories:
            for product in category.products:
                if product.id == product_id:
                    return product
        return None


# --- Building it ---------------------------------------------------------------------


def store_menu(
    *, store: Store, product_ids: list[int] | None = None, at: datetime | None = None
) -> Menu:
    """
    What the store sells right now. Pass product_ids to load only those products
    (checkout prices a cart without loading the whole menu).

    Hidden entirely: inactive products or categories, products that aren't in
    the store's catalogue or are unticked there, inactive modifiers.
    Shown but unavailable (greyed out): items staff marked out of stock, and
    products or modifiers whose required options are all out of stock.
    """
    link = CatalogueStore.objects.select_related("catalogue").filter(store=store).first()
    if link is None or not link.catalogue.is_active:
        return Menu(store_slug=store.slug, currency="EUR", categories=[])
    rows = _MenuRows.load(
        store=store, catalogue=link.catalogue, product_ids=product_ids, at=at or timezone.now()
    )
    return Menu(
        store_slug=store.slug,
        currency=link.catalogue.currency,
        categories=_MenuBuilder(rows).categories(),
    )


@dataclass
class _MenuRows:
    """Everything the menu needs, loaded in a fixed number of queries."""

    entries: list[CatalogueProduct]  # products with their price, in menu order
    product_links: list[ProductModifierGroup]
    child_links: list[ModifierChildGroup]
    modifiers: list[Modifier]
    price_overrides: dict[int, Decimal]  # modifier id -> catalogue price
    unavailable_products: set[int]
    unavailable_modifiers: set[int]

    @classmethod
    def load(
        cls, *, store: Store, catalogue: Catalogue, product_ids: list[int] | None, at: datetime
    ) -> "_MenuRows":
        entries = CatalogueProduct.objects.filter(
            catalogue=catalogue,
            is_available=True,
            product__is_active=True,
            product__category__is_active=True,
        )
        if product_ids is not None:
            entries = entries.filter(product_id__in=product_ids)
        entries = list(
            entries.select_related("product__category").order_by(
                "product__category__sort_order",
                "product__category_id",
                "product__sort_order",
                "product_id",
            )
        )
        product_ids = [entry.product_id for entry in entries]

        product_links = list(
            ProductModifierGroup.objects.filter(product_id__in=product_ids).select_related(
                "modifier_group"
            )
        )
        top_group_ids = {link.modifier_group_id for link in product_links}
        child_links = list(
            ModifierChildGroup.objects.filter(modifier__group_id__in=top_group_ids).select_related(
                "child_group"
            )
        )
        all_group_ids = top_group_ids | {link.child_group_id for link in child_links}

        return cls(
            entries=entries,
            product_links=product_links,
            child_links=child_links,
            modifiers=list(Modifier.objects.filter(group_id__in=all_group_ids, is_active=True)),
            price_overrides=dict(
                CatalogueModifierPrice.objects.filter(catalogue=catalogue).values_list(
                    "modifier_id", "price"
                )
            ),
            unavailable_products=set(
                StoreProductAvailability.objects.filter(
                    out_of_stock_at(at), store=store, product_id__in=product_ids
                ).values_list("product_id", flat=True)
            ),
            unavailable_modifiers=set(
                StoreModifierAvailability.objects.filter(
                    out_of_stock_at(at), store=store, modifier__group_id__in=all_group_ids
                ).values_list("modifier_id", flat=True)
            ),
        )


class _MenuBuilder:
    """Turns the loaded rows into the menu tree, without further queries."""

    def __init__(self, rows: _MenuRows) -> None:
        self.rows = rows
        self.modifiers_by_group: dict[int, list[Modifier]] = defaultdict(list)
        for modifier in rows.modifiers:
            self.modifiers_by_group[modifier.group_id].append(modifier)
        self.child_groups_by_modifier: dict[int, list[ModifierGroup]] = defaultdict(list)
        for link in rows.child_links:
            self.child_groups_by_modifier[link.modifier_id].append(link.child_group)
        self.groups_by_product: dict[int, list[ModifierGroup]] = defaultdict(list)
        for link in rows.product_links:
            self.groups_by_product[link.product_id].append(link.modifier_group)

    def categories(self) -> list[MenuCategory]:
        categories: dict[int, MenuCategory] = {}
        for entry in self.rows.entries:
            category = entry.product.category
            categories.setdefault(
                category.id,
                MenuCategory(
                    slug=category.slug, name=category.name, image=category.image, products=[]
                ),
            ).products.append(self.product(entry))
        return list(categories.values())

    def product(self, entry: CatalogueProduct) -> MenuProduct:
        product = entry.product
        groups = self.groups(self.groups_by_product[product.id], nested=False)
        return MenuProduct(
            id=product.id,
            sku=product.sku,
            name=product.name,
            description=product.description,
            image=product.image,
            price=entry.price,
            vat_rate=product.vat_rate,
            is_available=product.id not in self.rows.unavailable_products
            and all(group.can_be_satisfied for group in groups),
            modifier_groups=groups,
        )

    def groups(self, groups: list[ModifierGroup], *, nested: bool) -> list[MenuGroup]:
        """The groups as menu groups, leaving out groups with no active options."""
        menu_groups = [
            MenuGroup(
                id=group.id,
                name=group.name,
                min_choices=group.min_choices,
                max_choices=group.max_choices,
                modifiers=[
                    self.modifier(modifier, nested=nested)
                    for modifier in self.modifiers_by_group[group.id]
                ],
            )
            for group in groups
        ]
        return [group for group in menu_groups if group.modifiers]

    def modifier(self, modifier: Modifier, *, nested: bool) -> MenuModifier:
        # One level of nesting: options inside a nested group open nothing.
        child_groups = (
            [] if nested else self.groups(self.child_groups_by_modifier[modifier.id], nested=True)
        )
        return MenuModifier(
            id=modifier.id,
            name=modifier.name,
            sku=modifier.sku,
            price=self.rows.price_overrides.get(modifier.id, modifier.price),
            is_default=modifier.is_default,
            is_available=modifier.id not in self.rows.unavailable_modifiers
            and all(group.can_be_satisfied for group in child_groups),
            groups=child_groups,
        )


# --- Stock (store portal) ------------------------------------------------------------


@dataclass
class StockItem:
    id: int
    name: str
    out_of_stock: bool = False
    unavailable_until: datetime | None = None  # out of stock with no end: until reactivated


@dataclass
class StockSection:
    name: str  # a category (products) or a modifier group (options)
    items: list[StockItem]


@dataclass
class Stock:
    products: list[StockSection]
    modifiers: list[StockSection]
    closes_at: datetime | None = None  # when "until closing" ends, for the portal's button


def store_stock(*, store: Store, at: datetime | None = None) -> Stock:
    """
    What staff can mark out of stock: every product the store sells (by
    category) and every option those products use (by group), each with its
    "out of stock until" time if it is out of stock now (no time: until staff
    turn it back on).
    """
    at = at or timezone.now()
    link = CatalogueStore.objects.select_related("catalogue").filter(store=store).first()
    if link is None:
        return Stock(products=[], modifiers=[])
    rows = _MenuRows.load(store=store, catalogue=link.catalogue, product_ids=None, at=at)

    # Present in these = out of stock now; the value is the end (None: until reactivated).
    product_until = dict(
        StoreProductAvailability.objects.filter(out_of_stock_at(at), store=store).values_list(
            "product_id", "unavailable_until"
        )
    )
    modifier_until = dict(
        StoreModifierAvailability.objects.filter(out_of_stock_at(at), store=store).values_list(
            "modifier_id", "unavailable_until"
        )
    )

    def item(id: int, name: str, until: dict[int, datetime | None]) -> StockItem:
        return StockItem(id, name, id in until, until.get(id))

    categories: dict[int, StockSection] = {}
    for entry in rows.entries:
        category = entry.product.category
        categories.setdefault(category.id, StockSection(name=category.name, items=[])).items.append(
            item(entry.product.id, entry.product.name, product_until)
        )

    groups = {link.modifier_group_id: link.modifier_group for link in rows.product_links}
    groups |= {link.child_group_id: link.child_group for link in rows.child_links}
    sections: dict[int, StockSection] = {}
    for modifier in rows.modifiers:
        group = groups[modifier.group_id]
        sections.setdefault(
            group.id, StockSection(name=group.internal_name, items=[])
        ).items.append(item(modifier.id, modifier.name, modifier_until))

    return Stock(
        products=list(categories.values()),
        modifiers=sorted(sections.values(), key=lambda section: section.name),
        closes_at=end_of_business_day(at, store.opening_hours.all(), store.special_hours.all()),
    )
