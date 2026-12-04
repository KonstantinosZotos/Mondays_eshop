"""
Writes the old site's menu (parsed by woocommerce.py) to the catalog.

- Products keep their xqpos code as the SKU, so orders can be sent to xqpos.
- Options get a temporary code, WOO-OPT-<WooFood id>, until the xqpos
  connection (step 10) reads the real option codes from xqpos.
- Every store gets its own catalogue (price list) with the same prices for now;
  a product limited to some stores on the old site is only in their catalogues.
- VAT: 13%, except cocktails (alcohol) at 24%.
- The demo menu (DEMO- products) is switched off. It can't be deleted because
  test orders point to it.

Safe to run again: everything is matched by code (products by SKU, categories
by slug, groups by `import_code` = woofood:<id>, options by their WooFood id)
and updated with the export's values. English names and the groups' internal
names are only set when the item is new or the name is empty, so changes made
in admin are kept.
"""

from collections import defaultdict
from dataclasses import dataclass, field

from django.core.files.base import ContentFile
from django.db import transaction

from apps.stores.models import Store

from .models import (
    Catalogue,
    CatalogueProduct,
    CatalogueStore,
    Category,
    Modifier,
    ModifierGroup,
    Product,
    ProductModifierGroup,
    VatRate,
)
from .woocommerce import WooGroup, WooProduct, customer_group_name

# Store ids of the old site -> our store slugs.
WP_STORES = {
    5443: "mondays-agia-paraskevi",
    4600: "mondays-kallithea",
    4595: "mondays-tavros",
}

# Special offers of the old site, replaced by coupons in the new one.
SKIPPED_CATEGORIES = ["offers"]

# Category slug -> English name, in menu order.
CATEGORIES = {
    "kafes": "Coffee",
    "rofimata": "Hot drinks",
    "tsai-zesto": "Hot tea",
    "iced-tea": "Iced tea",
    "ximoi": "Fresh juices & smoothies",
    "my-juice": "Make your own juice",
    "granites": "Granitas",
    "giaourti": "Yogurt",
    "sandwiches": "Sandwiches",
    "salates": "Salads",
    "muffins-soft-cookies": "Muffins & soft cookies",
    "bares": "Raw nut bars",
    "cocktails": "Cocktails",
    "nero": "Water",
}

# Option group names shown to customers (Greek, English). The old site's titles
# were written as instructions ("Επιλέξτε είδος ζάχαρης τσαι") or left empty.
# Groups not listed keep their title without "Επιλέξτε".
GROUP_NAMES = {
    148: ("Ζάχαρη", "Sugar"),
    149: ("Είδος ζάχαρης", "Sweetener"),
    150: ("Έξτρα", "Extras"),
    152: ("Μέγεθος", "Size"),
    153: ("Ποικιλία", "Coffee blend"),
    159: ("Ζεστή ή κρύα", "Hot or iced"),
    160: ("Γάλα", "Milk"),
    163: ("Είδος ζάχαρης", "Sweetener"),
    164: ("Γάλα", "Milk"),
    165: ("Μέγεθος", "Size"),
    166: ("Γάλα", "Milk"),
    167: ("Βάση", "Base"),
    168: ("Φρούτα", "Fruit"),
    169: ("Έξτρα", "Extras"),
    170: ("Έξτρα", "Extras"),
    184: ("Έξτρα φρούτα", "Extra fruit"),
    186: ("Έξτρα", "Extras"),
    197: ("Μέγεθος", "Size"),
}

# Internal names (admin and the portal's stock page): what the group is and
# where it's used, since several groups share a customer name ("Γάλα").
INTERNAL_GROUP_NAMES = {
    148: "Ζάχαρη · Καφέδες",
    149: "Είδος ζάχαρης · Καφέδες",
    150: "Έξτρα · Καφέδες",
    152: "Μέγεθος · Espresso",
    153: "Ποικιλία · Καφέδες",
    159: "Ζεστή ή κρύα · Σοκολάτα",
    160: "Γάλα · Σοκολάτα vegan",
    163: "Είδος ζάχαρης · Τσάι",
    164: "Γάλα · Τσάι",
    165: "Μέγεθος · Χυμοί",
    166: "Γάλα · Smoothies",
    167: "Βάση · My juice",
    168: "Φρούτα · My juice",
    169: "Έξτρα · Χυμοί",
    170: "Αυγό βραστό · Πολύσπορο",
    184: "Έξτρα φρούτα · Χυμοί",
    186: "Έξτρα υλικά · Πολύσπορο",
    197: "Μέγεθος · Frappe & Nes",
}

DEFAULT_VAT = VatRate.REDUCED
VAT_BY_CATEGORY = {"cocktails": VatRate.STANDARD}

OPTION_SKU_PREFIX = "WOO-OPT-"
DEMO_SKU_PREFIX = "DEMO-"


def vat_for(product: WooProduct) -> int:
    return VAT_BY_CATEGORY.get(product.category_slug, DEFAULT_VAT)


def import_code(wp_id: int) -> str:
    """How a re-run finds the group it created: ModifierGroup.import_code."""
    return f"woofood:{wp_id}"


@dataclass
class ImportReport:
    products_created: int = 0
    products_updated: int = 0
    categories: int = 0
    groups: int = 0
    options: int = 0
    catalogues: list[str] = field(default_factory=list)
    images_saved: int = 0
    demo_products_disabled: int = 0
    warnings: list[str] = field(default_factory=list)


@transaction.atomic
def import_menu(
    *,
    products: list[WooProduct],
    groups: dict[int, WooGroup],
    stores: dict[int, Store],
    images: dict[str, tuple[str, bytes]] | None = None,
) -> ImportReport:
    """
    `stores`: old site store id -> Store. `images`: SKU -> (file name, bytes),
    saved only on products that have no image yet.
    """
    report = ImportReport()
    images = images or {}

    categories = _import_categories(products, report)
    modifier_groups = _import_groups(groups, report)
    catalogues = _store_catalogues(stores, report)

    positions = _positions(products)
    for woo in products:
        product, created = Product.objects.update_or_create(
            sku=woo.sku,
            defaults={
                "category": categories[woo.category_slug],
                "name_el": woo.name,
                "description_el": woo.description,
                "vat_rate": vat_for(woo),
                "includes_environmental_tax": woo.includes_environmental_tax,
                "sort_order": positions[woo.sku],
                "is_active": True,
            },
        )
        if created:
            report.products_created += 1
        else:
            report.products_updated += 1

        _link_groups(product, woo, modifier_groups, report)
        _set_prices(product, woo, catalogues, report)

        if woo.sku in images and not product.image:
            name, content = images[woo.sku]
            product.image.save(name, ContentFile(content), save=True)
            report.images_saved += 1

    report.demo_products_disabled = _disable_demo_menu(set(categories.values()))
    return report


def _import_categories(products: list[WooProduct], report: ImportReport) -> dict[str, Category]:
    order = list(CATEGORIES)
    names = {p.category_slug: p.category_name for p in products}
    categories = {}
    for slug, name in names.items():
        position = order.index(slug) + 1 if slug in order else len(order) + 1
        category, _created = Category.objects.update_or_create(
            slug=slug, defaults={"name_el": name, "sort_order": position, "is_active": True}
        )
        if not category.name_en and slug in CATEGORIES:
            category.name_en = CATEGORIES[slug]
            category.save(update_fields=["name_en"])
        categories[slug] = category
    report.categories = len(categories)
    return categories


def _import_groups(groups: dict[int, WooGroup], report: ImportReport) -> dict[int, ModifierGroup]:
    result = {}
    for wp_id, woo in groups.items():
        name, name_en = GROUP_NAMES.get(wp_id, (customer_group_name(woo.title), ""))
        group = ModifierGroup.objects.filter(import_code=import_code(wp_id)).first()
        if group is None:
            group = ModifierGroup(
                import_code=import_code(wp_id), internal_name=_new_internal_name(wp_id, name)
            )
        group.name_el = name
        if not group.name_en and name_en:
            group.name_en = name_en
        group.min_choices = woo.min_choices
        group.max_choices = woo.max_choices
        group.save()

        for position, option in enumerate(woo.options, start=1):
            Modifier.objects.update_or_create(
                group=group,
                sku=f"{OPTION_SKU_PREFIX}{option.wp_id}",
                defaults={
                    "name_el": option.name,
                    "price": option.price,
                    "is_default": option.is_default,
                    "sort_order": position,
                    "is_active": True,
                },
            )
            report.options += 1
        result[wp_id] = group
    report.groups = len(result)
    return result


def _new_internal_name(wp_id: int, name: str) -> str:
    """From INTERNAL_GROUP_NAMES; a group not listed there gets its WooFood id."""
    internal = INTERNAL_GROUP_NAMES.get(wp_id, name)
    if ModifierGroup.objects.filter(internal_name=internal).exists():  # must be unique
        internal = f"{name} (WooFood {wp_id})"
    return internal


def _store_catalogues(stores: dict[int, Store], report: ImportReport) -> dict[int, Catalogue]:
    """One catalogue per store, named after it, which the store then uses."""
    catalogues = {}
    for wp_id, store in stores.items():
        catalogue, _created = Catalogue.objects.get_or_create(
            name=store.name_el, defaults={"currency": "EUR"}
        )
        if not catalogue.is_active:
            catalogue.is_active = True
            catalogue.save(update_fields=["is_active"])
        CatalogueStore.objects.update_or_create(store=store, defaults={"catalogue": catalogue})
        catalogues[wp_id] = catalogue
        report.catalogues.append(catalogue.name)
    # A catalogue no store uses any more (the demo one) is switched off.
    Catalogue.objects.filter(store_links__isnull=True).update(is_active=False)
    return catalogues


def _positions(products: list[WooProduct]) -> dict[str, int]:
    """Within each category, best sellers on the old site come first."""
    by_category: dict[str, list[WooProduct]] = defaultdict(list)
    for product in products:
        by_category[product.category_slug].append(product)
    positions = {}
    for items in by_category.values():
        for position, product in enumerate(sorted(items, key=lambda p: -p.sales), start=1):
            positions[product.sku] = position
    return positions


def _link_groups(
    product: Product,
    woo: WooProduct,
    modifier_groups: dict[int, ModifierGroup],
    report: ImportReport,
) -> None:
    wanted = []
    for wp_id in woo.group_ids:
        if wp_id in modifier_groups:
            wanted.append(modifier_groups[wp_id])
        else:
            report.warnings.append(f"{woo.name}: option group {wp_id} not found on its page")
    ProductModifierGroup.objects.filter(product=product).exclude(modifier_group__in=wanted).delete()
    for position, group in enumerate(wanted, start=1):
        ProductModifierGroup.objects.update_or_create(
            product=product, modifier_group=group, defaults={"sort_order": position}
        )


def _set_prices(
    product: Product,
    woo: WooProduct,
    catalogues: dict[int, Catalogue],
    report: ImportReport,
) -> None:
    unknown = [i for i in woo.store_ids if i not in catalogues]
    if unknown:
        report.warnings.append(f"{woo.name}: unknown store ids {unknown}")
    sold_in = set(woo.store_ids) & set(catalogues) if woo.store_ids else set(catalogues)
    for wp_id, catalogue in catalogues.items():
        if wp_id in sold_in:
            CatalogueProduct.objects.update_or_create(
                catalogue=catalogue,
                product=product,
                defaults={"price": woo.price, "is_available": True},
            )
        else:
            CatalogueProduct.objects.filter(catalogue=catalogue, product=product).delete()


def _disable_demo_menu(imported_categories: set[Category]) -> int:
    disabled = Product.objects.filter(sku__startswith=DEMO_SKU_PREFIX, is_active=True).update(
        is_active=False
    )
    Category.objects.filter(products__sku__startswith=DEMO_SKU_PREFIX).exclude(
        pk__in=[c.pk for c in imported_categories]
    ).update(is_active=False)
    return disabled
