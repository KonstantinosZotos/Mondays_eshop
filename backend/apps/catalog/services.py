"""
Write operations of the catalog.

Out of stock: staff mark a product or modifier unavailable in their store
"until" a moment. By default that is the end of the store's working day, so
items come back on their own the next morning. With `indefinitely` there is no
end: the item stays out of stock until staff turn it back on (an empty
`unavailable_until`). Staff use the store portal; HQ can also do it in admin.
"""

from datetime import datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.stores.hours import end_of_business_day
from apps.stores.models import Store

from .models import (
    Catalogue,
    CatalogueProduct,
    Modifier,
    Product,
    StoreModifierAvailability,
    StoreProductAvailability,
)

# --- Out of stock ----------------------------------------------------------------------


def product_mark_unavailable(
    *, store: Store, product: Product, until: datetime | None = None, indefinitely: bool = False
) -> StoreProductAvailability:
    until = None if indefinitely else _until(store, until)
    entry, _created = StoreProductAvailability.objects.update_or_create(
        store=store, product=product, defaults={"unavailable_until": until}
    )
    return entry


def product_mark_available(*, store: Store, product: Product) -> None:
    StoreProductAvailability.objects.filter(store=store, product=product).delete()


def modifier_mark_unavailable(
    *, store: Store, modifier: Modifier, until: datetime | None = None, indefinitely: bool = False
) -> StoreModifierAvailability:
    until = None if indefinitely else _until(store, until)
    entry, _created = StoreModifierAvailability.objects.update_or_create(
        store=store, modifier=modifier, defaults={"unavailable_until": until}
    )
    return entry


def modifier_mark_available(*, store: Store, modifier: Modifier) -> None:
    StoreModifierAvailability.objects.filter(store=store, modifier=modifier).delete()


def _until(store: Store, until: datetime | None) -> datetime:
    now = timezone.now()
    if until is None:
        return end_of_business_day(now, store.opening_hours.all(), store.special_hours.all())
    if until <= now:
        raise ValidationError(_("“Until” must be in the future."), code="until_in_past")
    return until


# --- Catalogues -------------------------------------------------------------------------


@transaction.atomic
def catalogue_add_missing_products(*, catalogue: Catalogue) -> int:
    """
    Add every active product that isn't in the catalogue yet, so HQ doesn't
    type 100 rows by hand. They are added UNAVAILABLE at €0.00: nothing is sold
    until HQ sets the price and ticks "available". Returns how many were added.
    """
    existing = CatalogueProduct.objects.filter(catalogue=catalogue).values("product_id")
    missing = Product.objects.filter(is_active=True).exclude(pk__in=existing)
    created = CatalogueProduct.objects.bulk_create(
        CatalogueProduct(
            catalogue=catalogue, product=product, price=Decimal("0.00"), is_available=False
        )
        for product in missing
    )
    return len(created)
