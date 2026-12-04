from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog import demo_menu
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


class Command(BaseCommand):
    help = (
        "Development only: load a demo menu (made-up prices, DEMO- codes) and assign "
        "its catalogue to every store without one. Run load_initial_stores first."
    )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        if not settings.DEBUG:
            raise CommandError("The demo menu is for development only (DEBUG is off).")
        if Product.objects.filter(sku__startswith=demo_menu.SKU_PREFIX).exists():
            self.stdout.write("The demo menu is already loaded.")
            return

        categories = {
            slug: Category.objects.create(slug=slug, name_el=el, name_en=en, sort_order=position)
            for position, (slug, el, en) in enumerate(demo_menu.CATEGORIES, start=1)
        }
        groups = self._create_modifier_groups()
        catalogue = Catalogue.objects.create(name=demo_menu.CATALOGUE_NAME)

        for position, (suffix, category, el, en, price, vat, group_names) in enumerate(
            demo_menu.PRODUCTS, start=1
        ):
            product = Product.objects.create(
                sku=f"{demo_menu.SKU_PREFIX}{suffix}",
                category=categories[category],
                name_el=el,
                name_en=en,
                vat_rate=vat,
                sort_order=position,
            )
            CatalogueProduct.objects.create(catalogue=catalogue, product=product, price=price)
            for order, name in enumerate(group_names, start=1):
                ProductModifierGroup.objects.create(
                    product=product, modifier_group=groups[name], sort_order=order
                )

        stores = Store.objects.filter(catalogue_link__isnull=True)
        CatalogueStore.objects.bulk_create(
            CatalogueStore(catalogue=catalogue, store=store) for store in stores
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Loaded {len(demo_menu.PRODUCTS)} demo products; "
                f"catalogue assigned to {len(stores)} store(s)."
            )
        )

    def _create_modifier_groups(self) -> dict[str, ModifierGroup]:
        groups: dict[str, ModifierGroup] = {}
        nested: list[tuple[Modifier, str]] = []
        for internal_name, spec in demo_menu.MODIFIER_GROUPS.items():
            el, en, min_choices, max_choices, options = spec
            group = ModifierGroup.objects.create(
                internal_name=internal_name,
                name_el=el,
                name_en=en,
                min_choices=min_choices,
                max_choices=max_choices,
            )
            groups[internal_name] = group
            for order, (option_el, option_en, price, is_default, opens) in enumerate(
                options, start=1
            ):
                modifier = Modifier.objects.create(
                    group=group,
                    name_el=option_el,
                    name_en=option_en,
                    price=price,
                    is_default=is_default,
                    sort_order=order,
                )
                if opens:
                    nested.append((modifier, opens))
        for modifier, child_name in nested:
            ModifierChildGroup.objects.create(modifier=modifier, child_group=groups[child_name])
        return groups
