"""
Actions that change data in the accounts module.

Views call these functions instead of changing models directly, so the rules
live in one place and can be tested without HTTP. Each function that touches
several rows runs in a database transaction: it fully succeeds or fully fails.

Arguments after "*" must be passed by name, e.g. address_create(user=u, ...),
which keeps calls readable.
"""

from typing import Any

from django.contrib.gis.geos import Point
from django.db import transaction

from .models import Address, User

# Fields a customer may change on their own profile. Email is not here:
# changing it goes through allauth, which verifies the new address first.
PROFILE_FIELDS = {"first_name", "last_name", "phone", "preferred_language", "marketing_opt_in"}

ADDRESS_FIELDS = {
    "label",
    "street",
    "street_number",
    "floor",
    "doorbell_name",
    "city",
    "postal_code",
    "notes",
}


# --- Profile -----------------------------------------------------------------


def user_update_profile(*, user: User, data: dict[str, Any]) -> User:
    for field, value in data.items():
        if field in PROFILE_FIELDS:
            setattr(user, field, value)
    user.full_clean(exclude=["password"])
    user.save()
    return user


@transaction.atomic
def user_delete_account(*, user: User) -> None:
    """
    Permanently delete a customer account (GDPR "right to erasure"; also
    required by Apple for apps that allow signup).

    Saved addresses are deleted with the user. Orders will be kept, as tax law
    requires, with their own copy of the contact details and no link to the user.
    """
    user.delete()


# --- Addresses ---------------------------------------------------------------


@transaction.atomic
def address_create(
    *,
    user: User,
    data: dict[str, Any],
    latitude: float | None = None,
    longitude: float | None = None,
    make_default: bool = False,
) -> Address:
    address = Address(user=user, **_address_fields(data))
    address.location = _point(latitude, longitude)

    # A customer's first address is always their default.
    is_first_address = not Address.objects.filter(user=user).exists()
    if make_default or is_first_address:
        _clear_default(user=user)
        address.is_default = True

    address.full_clean()
    address.save()
    return address


@transaction.atomic
def address_update(
    *,
    address: Address,
    data: dict[str, Any],
    latitude: float | None = None,
    longitude: float | None = None,
) -> Address:
    for field, value in _address_fields(data).items():
        setattr(address, field, value)
    if latitude is not None and longitude is not None:
        address.location = _point(latitude, longitude)
    address.full_clean()
    address.save()
    return address


@transaction.atomic
def address_set_default(*, address: Address) -> Address:
    _clear_default(user=address.user)
    address.is_default = True
    address.save(update_fields=["is_default", "updated_at"])
    return address


@transaction.atomic
def address_delete(*, address: Address) -> None:
    user, was_default = address.user, address.is_default
    address.delete()

    # Deleting the default address makes the most recent remaining one default.
    if was_default:
        newest = Address.objects.filter(user=user).order_by("-created_at").first()
        if newest:
            address_set_default(address=newest)


# --- Helpers (private to this module) -----------------------------------------


def _clear_default(*, user: User) -> None:
    Address.objects.filter(user=user, is_default=True).update(is_default=False)


def _address_fields(data: dict[str, Any]) -> dict[str, Any]:
    return {field: value for field, value in data.items() if field in ADDRESS_FIELDS}


def _point(latitude: float | None, longitude: float | None) -> Point | None:
    if latitude is None or longitude is None:
        return None
    # Careful: a Point is (x, y), which on a map means (longitude, latitude).
    return Point(longitude, latitude, srid=4326)
