"""The import of the old WooCommerce site's menu (parser + catalog writes)."""

import importlib
from decimal import Decimal
from io import StringIO

import pytest
from django.apps import apps
from django.core.management import call_command

from apps.catalog.menu_import import import_menu
from apps.catalog.models import (
    Catalogue,
    CatalogueProduct,
    Category,
    Modifier,
    ModifierGroup,
    Product,
)
from apps.catalog.pricing import xqpos_unit_price
from apps.catalog.selectors import store_menu
from apps.catalog.tests.factories import (
    make_catalogue,
    make_category,
    make_group,
    make_product,
    set_price,
)
from apps.catalog.woocommerce import (
    customer_group_name,
    parse_export,
    parse_option_groups,
    php_array_values,
)
from apps.stores.models import Store

# A WordPress export with three products and a photo, cut down to the parts we read.
EXPORT = """<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"
     xmlns:wp="http://wordpress.org/export/1.2/"><channel>
<item>
  <title><![CDATA[Freddo espresso]]></title>
  <link>https://old.example/shop/freddo-espresso/</link>
  <excerpt:encoded><![CDATA[<p>Διπλός &amp; κρύος</p>]]></excerpt:encoded>
  <wp:post_id>10</wp:post_id><wp:status><![CDATA[publish]]></wp:status>
  <wp:post_type><![CDATA[product]]></wp:post_type>
  <category domain="product_cat" nicename="kafes"><![CDATA[Καφέδες]]></category>
  <wp:postmeta><wp:meta_key>pro_gnosi</wp:meta_key><wp:meta_value>FC005</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>_price</wp:meta_key><wp:meta_value>2.3</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>foros</wp:meta_key><wp:meta_value>Yes</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>total_sales</wp:meta_key><wp:meta_value>500</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>_thumbnail_id</wp:meta_key><wp:meta_value>99</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>extra_options_select</wp:meta_key>
    <wp:meta_value><![CDATA[a:2:{i:0;s:3:"152";i:1;s:3:"999";}]]></wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>checked_extra_stores</wp:meta_key>
    <wp:meta_value><![CDATA[a:0:{}]]></wp:meta_value></wp:postmeta>
</item>
<item>
  <title><![CDATA[Lucky sparrow]]></title>
  <link>https://old.example/shop/lucky-sparrow/</link>
  <wp:post_id>11</wp:post_id><wp:status><![CDATA[publish]]></wp:status>
  <wp:post_type><![CDATA[product]]></wp:post_type>
  <category domain="product_cat" nicename="cocktails"><![CDATA[Cocktails]]></category>
  <wp:postmeta><wp:meta_key>pro_gnosi</wp:meta_key><wp:meta_value>FC053</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>_price</wp:meta_key><wp:meta_value>6.60</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>foros</wp:meta_key><wp:meta_value>No</wp:meta_value></wp:postmeta>
  <wp:postmeta><wp:meta_key>checked_extra_stores</wp:meta_key>
    <wp:meta_value><![CDATA[a:1:{i:4600;i:4600;}]]></wp:meta_value></wp:postmeta>
</item>
<item>
  <title><![CDATA[Freddo espresso]]></title>
  <wp:post_id>12</wp:post_id><wp:status><![CDATA[publish]]></wp:status>
  <wp:post_type><![CDATA[product]]></wp:post_type>
  <category domain="product_cat" nicename="offers"><![CDATA[Καφές 1 + 1 δώρο]]></category>
  <wp:postmeta><wp:meta_key>pro_gnosi</wp:meta_key><wp:meta_value>FC005</wp:meta_value></wp:postmeta>
</item>
<item>
  <title>photo</title>
  <wp:post_id>99</wp:post_id><wp:post_type><![CDATA[attachment]]></wp:post_type>
  <wp:attachment_url>https://old.example/up/freddo.jpg</wp:attachment_url>
  <wp:postmeta><wp:meta_key>_wp_attachment_metadata</wp:meta_key>
    <wp:meta_value><![CDATA[a:1:{s:5:"sizes";a:1:{s:18:"woocommerce_single";a:2:{s:4:"file";s:18:"freddo-600x600.jpg";s:5:"width";i:600;}}}]]></wp:meta_value>
  </wp:postmeta>
</item>
</channel></rss>"""

# A product page's WooFood form: one pick-one group, one checkbox group with no
# name (999 isn't in menu_import.GROUP_NAMES, so it gets the fallback name).
PAGE = """
<ul class="extra-options-accordion">
<li id="extra_option_category_id[152]" class="woofood_flat_category" required min-options="1"
    max-options=99999 cat-id="152">
  <a class="wf-flat-style-title">Επιλέξτε μέγεθος</a>
  <ul>
    <input class="inp-woofood-cbx checked_by_default" type="radio"
      value="%7B%22id%22%3A3849%2C%22price_float%22%3A0%2C%22name%22%3A%22%5Cu0394%5Cu03b9%5Cu03c0%5Cu03bb%5Cu03cc%5Cu03c2%22%7D">
    <input class="inp-woofood-cbx" type="radio"
      value="%7B%22id%22%3A3850%2C%22price_float%22%3A1%2C%22name%22%3A%22XLarge%22%7D">
  </ul>
</li>
<li id="extra_option_category_id[999]" class="woofood_flat_category" min-options="0"
    max-options=99999 cat-id="999">
  <a class="wf-flat-style-title">Επιλέξτε .</a>
  <ul>
    <input class="inp-woofood-cbx" type="checkbox"
      value="%7B%22id%22%3A3771%2C%22price_float%22%3A0.5%2C%22name%22%3A%22Oat%22%7D">
    <input class="inp-woofood-cbx" type="checkbox"
      value="%7B%22id%22%3A3774%2C%22price_float%22%3A0%2C%22name%22%3A%22Cinnamon%22%7D">
  </ul>
</li>
</ul>"""


# --- Parsing ---------------------------------------------------------------------------


def test_export_is_parsed_and_offer_categories_skipped():
    products = parse_export(EXPORT, skip_categories=["offers"])

    assert [p.sku for p in products] == ["FC005", "FC053"]
    freddo, cocktail = products
    assert freddo.price == Decimal("2.30")
    assert freddo.description == "Διπλός & κρύος"
    assert freddo.includes_environmental_tax and not cocktail.includes_environmental_tax
    assert freddo.group_ids == (152, 999)
    assert freddo.store_ids == () and cocktail.store_ids == (4600,)
    assert freddo.image_url == "https://old.example/up/freddo-600x600.jpg"
    assert cocktail.image_url == ""


def test_php_arrays_are_read():
    assert php_array_values('a:2:{i:0;s:3:"152";i:1;s:3:"148";}') == ["152", "148"]
    assert php_array_values('a:2:{i:5443;s:4:"5443";i:4600;i:4600;}') == ["5443", "4600"]
    assert php_array_values("a:0:{}") == php_array_values("") == []


def test_option_groups_are_read_from_the_product_page():
    size, extras = parse_option_groups(PAGE)

    assert (size.wp_id, size.title, size.min_choices, size.max_choices) == (
        152,
        "Επιλέξτε μέγεθος",
        1,
        1,
    )
    assert [(o.wp_id, o.name, o.price, o.is_default) for o in size.options] == [
        (3849, "Διπλός", Decimal("0.00"), True),
        (3850, "XLarge", Decimal("1.00"), False),
    ]
    # Not required, checkboxes: up to as many as there are options.
    assert (extras.min_choices, extras.max_choices) == (0, 2)


def test_group_titles_become_short_names():
    assert customer_group_name("Επιλέξτε μέγεθος.") == "Μέγεθος"
    assert customer_group_name("Επιλέξτε .") == customer_group_name("") == "Έξτρα"


# --- Writing to the catalog ------------------------------------------------------------


@pytest.fixture
def stores(db):
    call_command("load_initial_stores", stdout=StringIO())
    return {
        5443: Store.objects.get(slug="mondays-agia-paraskevi"),
        4600: Store.objects.get(slug="mondays-kallithea"),
        4595: Store.objects.get(slug="mondays-tavros"),
    }


def _import(stores, **kwargs):
    products = parse_export(EXPORT, skip_categories=["offers"])
    groups = {group.wp_id: group for group in parse_option_groups(PAGE)}
    return import_menu(products=products, groups=groups, stores=stores, **kwargs)


def test_import_creates_a_catalogue_per_store_with_the_old_rules(stores):
    report = _import(stores)

    assert report.products_created == 2 and report.warnings == []
    freddo = Product.objects.get(sku="FC005")
    cocktail = Product.objects.get(sku="FC053")
    assert freddo.vat_rate == 13 and freddo.includes_environmental_tax
    assert cocktail.vat_rate == 24 and not cocktail.includes_environmental_tax
    assert Category.objects.get(slug="kafes").name_en == "Coffee"

    # Every store uses its own catalogue; the cocktail is only sold in Kallithea.
    for store in stores.values():
        assert store.catalogue_link.catalogue.name == store.name_el
        assert store_menu(store=store).product(freddo.pk).price == Decimal("2.30")
    assert CatalogueProduct.objects.filter(product=cocktail).count() == 1
    assert store_menu(store=stores[4600]).product(cocktail.pk) is not None

    # Options keep the WooFood id as a temporary xqpos code.
    groups = list(freddo.modifier_groups.order_by("product_links__sort_order"))
    assert [g.name_el for g in groups] == ["Μέγεθος", "Έξτρα"]
    assert groups[0].name_en == "Size"
    assert Modifier.objects.get(sku="WOO-OPT-3850").price == Decimal("1.00")
    # Clear internal names for admin and the stock page; the WooFood id goes
    # to import_code. Group 999 isn't in INTERNAL_GROUP_NAMES: its plain name.
    assert [(g.internal_name, g.import_code) for g in groups] == [
        ("Μέγεθος · Espresso", "woofood:152"),
        ("Έξτρα", "woofood:999"),
    ]


def test_import_can_run_again_and_updates_instead_of_duplicating(stores):
    _import(stores)
    Product.objects.filter(sku="FC005").update(name_el="Παλιό όνομα")

    report = _import(stores)

    assert report.products_created == 0 and report.products_updated == 2
    assert Product.objects.count() == 2
    assert Product.objects.get(sku="FC005").name_el == "Freddo espresso"
    assert Modifier.objects.filter(sku="WOO-OPT-3849").count() == 1
    assert Catalogue.objects.count() == 3


def test_a_group_renamed_in_admin_keeps_its_name_on_a_new_import(stores):
    _import(stores)
    ModifierGroup.objects.filter(import_code="woofood:152").update(internal_name="Μέγεθος καφέ")

    _import(stores)

    assert ModifierGroup.objects.get(import_code="woofood:152").internal_name == "Μέγεθος καφέ"
    assert ModifierGroup.objects.count() == 2


def test_an_unlisted_group_gets_its_id_when_its_name_is_taken(stores):
    make_group("Έξτρα")  # e.g. made by hand in admin

    _import(stores)

    assert ModifierGroup.objects.get(import_code="woofood:999").internal_name == (
        "Έξτρα (WooFood 999)"
    )


@pytest.mark.django_db
def test_the_migration_moves_the_old_id_out_of_the_name():
    migration = importlib.import_module("apps.catalog.migrations.0003_modifiergroup_import_code")
    make_group("Γάλα · wf164")
    make_group("Γάλα Smoothie · wf166")
    make_group("Κάτι · wf500")  # not in the list: keeps its name, plus the id
    make_group("Γάλα · Τσάι · παλιό")  # made by hand: untouched

    migration.move_import_codes(apps, None)

    names = dict(ModifierGroup.objects.values_list("internal_name", "import_code"))
    assert names == {
        "Γάλα · Τσάι": "woofood:164",
        "Γάλα · Smoothies": "woofood:166",
        "Κάτι (WooFood 500)": "woofood:500",
        "Γάλα · Τσάι · παλιό": "",
    }


def test_import_switches_off_the_demo_menu(stores):
    demo_category = make_category(slug="coffee")
    demo = make_product(sku="DEMO-001", category=demo_category)
    set_price(make_catalogue(name="Greece (demo)", stores=list(stores.values())), demo, "3.00")

    report = _import(stores)

    demo.refresh_from_db()
    demo_category.refresh_from_db()
    assert report.demo_products_disabled == 1
    assert not demo.is_active and not demo_category.is_active
    assert not Catalogue.objects.get(name="Greece (demo)").is_active


def test_photos_are_saved_only_when_missing(stores, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    report = _import(stores, images={"FC005": ("FC005.jpg", _tiny_jpeg())})

    assert report.images_saved == 1
    assert Product.objects.get(sku="FC005").image.name.startswith("catalog/products/FC005")
    assert _import(stores, images={"FC005": ("FC005.jpg", _tiny_jpeg())}).images_saved == 0


def _tiny_jpeg() -> bytes:
    from io import BytesIO

    from PIL import Image

    buffer = BytesIO()
    Image.new("RGB", (2, 2), "green").save(buffer, "JPEG")
    return buffer.getvalue()


# --- The environmental tax ---------------------------------------------------------------------


def test_the_environmental_tax_is_taken_off_only_where_our_price_includes_it(settings):
    settings.ENVIRONMENTAL_TAX = Decimal("0.10")

    assert xqpos_unit_price(Decimal("2.30"), includes_environmental_tax=True) == Decimal("2.20")
    assert xqpos_unit_price(Decimal("2.30"), includes_environmental_tax=False) == Decimal("2.30")
    assert xqpos_unit_price(Decimal("0.05"), includes_environmental_tax=True) == Decimal("0.00")
