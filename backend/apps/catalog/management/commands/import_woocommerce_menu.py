"""
Imports the real menu from the old ordering site (order.mondayscafe.gr):

    python manage.py import_woocommerce_menu /path/to/export.xml --dry-run
    python manage.py import_woocommerce_menu /path/to/export.xml

The XML is the WordPress export (Tools → Export → Products). Option groups
and photos are downloaded from the old site, so it must still be online.
See apps/catalog/menu_import.py for what is created.
"""

import hashlib
import time
import urllib.request
from pathlib import Path
from urllib.parse import quote, urlparse

from django.core.management.base import BaseCommand, CommandError

from apps.catalog import menu_import
from apps.catalog.models import Product
from apps.catalog.woocommerce import (
    WooGroup,
    WooOption,
    WooProduct,
    parse_export,
    parse_option_groups,
)
from apps.stores.models import Store

USER_AGENT = "Mozilla/5.0 (compatible; mondays-menu-import)"
PAUSE_SECONDS = 0.5  # between requests, to go easy on the old site


class Command(BaseCommand):
    help = "Import the menu of the old WooCommerce ordering site from its WordPress export."

    def add_arguments(self, parser) -> None:
        parser.add_argument("xml", help="The WordPress export file (.xml).")
        parser.add_argument(
            "--dry-run", action="store_true", help="Show what would be imported; save nothing."
        )
        parser.add_argument("--no-images", action="store_true", help="Don't download photos.")
        parser.add_argument(
            "--cache-dir",
            help="Keep downloaded product pages here, so a re-run doesn't fetch them again.",
        )

    def handle(self, *args, **options) -> None:
        path = Path(options["xml"])
        if not path.is_file():
            raise CommandError(f"File not found: {path}")
        self.cache_dir = Path(options["cache_dir"]) if options["cache_dir"] else None

        products = parse_export(
            path.read_text(encoding="utf-8"), skip_categories=menu_import.SKIPPED_CATEGORIES
        )
        products = self._without_problems(products)
        stores = self._stores()
        groups = self._option_groups(products)

        if options["dry_run"]:
            self._print_plan(products, groups, stores)
            return

        images = {} if options["no_images"] else self._images(products)
        report = menu_import.import_menu(
            products=products, groups=groups, stores=stores, images=images
        )
        for warning in report.warnings:
            self.stdout.write(self.style.WARNING(warning))
        self.stdout.write(
            self.style.SUCCESS(
                f"Products: {report.products_created} new, {report.products_updated} updated · "
                f"{report.categories} categories · {report.groups} option groups "
                f"({report.options} options) · {report.images_saved} photos · "
                f"catalogues: {', '.join(report.catalogues)} · "
                f"demo products switched off: {report.demo_products_disabled}"
            )
        )

    # --- Inputs ---------------------------------------------------------------------------

    def _without_problems(self, products: list[WooProduct]) -> list[WooProduct]:
        """Products without an xqpos code can't be sent to xqpos; duplicates are skipped."""
        seen: set[str] = set()
        kept = []
        for product in products:
            if not product.sku:
                self.stdout.write(self.style.WARNING(f"Skipped, no xqpos code: {product.name}"))
            elif product.sku in seen:
                self.stdout.write(self.style.WARNING(f"Skipped, duplicate code: {product.name}"))
            else:
                seen.add(product.sku)
                kept.append(product)
        return kept

    def _stores(self) -> dict[int, Store]:
        stores = {}
        for wp_id, slug in menu_import.WP_STORES.items():
            try:
                stores[wp_id] = Store.objects.get(slug=slug)
            except Store.DoesNotExist as error:
                message = f"Store “{slug}” not found. Run load_initial_stores first."
                raise CommandError(message) from error
        return stores

    def _option_groups(self, products: list[WooProduct]) -> dict[int, WooGroup]:
        """
        WooFood groups are shared by all products, so a page is only fetched
        when the product uses a group not seen yet.
        """
        groups: dict[int, WooGroup] = {}
        for product in products:
            if all(wp_id in groups for wp_id in product.group_ids):
                continue
            page = self._fetch(product.url).decode("utf-8")
            for group in parse_option_groups(page):
                groups.setdefault(group.wp_id, group)
        return groups

    def _images(self, products: list[WooProduct]) -> dict[str, tuple[str, bytes]]:
        with_image = set(
            Product.objects.exclude(image="").values_list("sku", flat=True)
        )  # never replace a photo already set
        images = {}
        for product in products:
            if not product.image_url or product.sku in with_image:
                continue
            extension = Path(urlparse(product.image_url).path).suffix.lower() or ".jpg"
            images[product.sku] = (f"{product.sku}{extension}", self._fetch(product.image_url))
        return images

    def _fetch(self, url: str) -> bytes:
        if self.cache_dir:
            cached = self.cache_dir / hashlib.sha256(url.encode()).hexdigest()
            if cached.exists():
                return cached.read_bytes()
        self.stdout.write(f"Downloading {url}")
        # Some photo names are Greek ("Panini-ολικής-greek.jpg"): encode them.
        safe_url = quote(url, safe=":/?=&%")
        request = urllib.request.Request(safe_url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                content = response.read()
        except OSError as error:
            raise CommandError(f"Could not download {url}: {error}") from error
        time.sleep(PAUSE_SECONDS)
        if self.cache_dir:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            cached.write_bytes(content)
        return content

    # --- Dry run --------------------------------------------------------------------------

    def _print_plan(
        self,
        products: list[WooProduct],
        groups: dict[int, WooGroup],
        stores: dict[int, Store],
    ) -> None:
        store_names = {wp_id: store.name_el for wp_id, store in stores.items()}
        current = None
        for product in sorted(
            products, key=lambda p: (_category_position(p.category_slug), -p.sales)
        ):
            if product.category_name != current:
                current = product.category_name
                self.stdout.write(self.style.MIGRATE_HEADING(f"\n{current}"))
            sold_in = (
                ", ".join(store_names.get(i, str(i)) for i in product.store_ids)
                if product.store_ids
                else "all stores"
            )
            flags = f"VAT {menu_import.vat_for(product)}%"
            if product.includes_environmental_tax:
                flags += " · env. tax"
            self.stdout.write(
                f"  {product.sku:<8} {product.name:<45} €{product.price:>5}  {flags}  "
                f"[{sold_in}] groups {list(product.group_ids)}"
            )
        self.stdout.write(self.style.MIGRATE_HEADING("\nOption groups"))
        for wp_id, group in groups.items():
            options = ", ".join(_describe(option) for option in group.options)
            self.stdout.write(
                f"  wf{wp_id} “{group.title}” choose {group.min_choices}-{group.max_choices}: "
                f"{options}"
            )
        self.stdout.write(self.style.SUCCESS(f"\n{len(products)} products. Nothing was saved."))


def _describe(option: WooOption) -> str:
    text = option.name
    if option.price:
        text += f" +€{option.price}"
    if option.is_default:
        text += " (default)"
    return text


def _category_position(slug: str) -> int:
    order = list(menu_import.CATEGORIES)
    return order.index(slug) if slug in order else len(order)
