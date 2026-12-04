import pytest
from django.db import IntegrityError
from django.urls import reverse

from apps.accounts import services
from apps.accounts.models import Address

LIST_URL = reverse("accounts:address-list")

ADDRESS = {
    "street": "Ermou",
    "street_number": "10",
    "floor": "2",
    "doorbell_name": "Papadopoulou",
    "city": "Athens",
    "postal_code": "10563",
}


def detail_url(address: Address) -> str:
    return reverse("accounts:address-detail", args=[address.pk])


def create_address(user, **extra) -> Address:
    return services.address_create(user=user, data={**ADDRESS, **extra})


# --- Rules (service layer) ------------------------------------------------------


def test_first_address_becomes_default(user):
    address = create_address(user)

    assert address.is_default


def test_second_address_is_not_default_unless_asked(user):
    first = create_address(user)
    second = create_address(user)

    first.refresh_from_db()
    assert first.is_default
    assert not second.is_default


def test_new_default_replaces_old_default(user):
    first = create_address(user)
    second = services.address_create(user=user, data=ADDRESS, make_default=True)

    first.refresh_from_db()
    assert not first.is_default
    assert second.is_default


def test_deleting_default_promotes_newest_remaining_address(user):
    default = create_address(user)
    older = create_address(user, label="older")
    newer = create_address(user, label="newer")

    services.address_delete(address=default)

    older.refresh_from_db()
    newer.refresh_from_db()
    assert newer.is_default
    assert not older.is_default


def test_database_refuses_two_default_addresses(user):
    create_address(user)  # default

    # Bypass the service on purpose: the database constraint must still hold.
    with pytest.raises(IntegrityError):
        Address.objects.create(user=user, is_default=True, **ADDRESS)


def test_location_is_stored_as_longitude_latitude(user):
    address = services.address_create(user=user, data=ADDRESS, latitude=37.97, longitude=23.73)

    assert (address.location.x, address.location.y) == (23.73, 37.97)


# --- API -------------------------------------------------------------------------


def test_create_address_via_api(auth_client):
    response = auth_client.post(
        LIST_URL, {**ADDRESS, "latitude": 37.9757, "longitude": 23.7339}, format="json"
    )

    assert response.status_code == 201
    body = response.json()
    assert body["is_default"] is True
    assert (body["latitude"], body["longitude"]) == (37.9757, 23.7339)


def test_latitude_without_longitude_is_rejected(auth_client):
    response = auth_client.post(LIST_URL, {**ADDRESS, "latitude": 37.9}, format="json")

    assert response.status_code == 400


def test_list_shows_only_my_addresses(auth_client, user, other_user):
    create_address(user, label="mine")
    create_address(other_user, label="not mine")

    response = auth_client.get(LIST_URL)

    assert [a["label"] for a in response.json()] == ["mine"]


def test_cannot_read_change_or_delete_another_users_address(auth_client, other_user):
    theirs = create_address(other_user)

    assert auth_client.get(detail_url(theirs)).status_code == 404
    assert auth_client.patch(detail_url(theirs), {"city": "X"}, format="json").status_code == 404
    assert auth_client.delete(detail_url(theirs)).status_code == 404
    assert Address.objects.filter(pk=theirs.pk).exists()


def test_update_address(auth_client, user):
    address = create_address(user)

    response = auth_client.patch(detail_url(address), {"floor": "3"}, format="json")

    assert response.status_code == 200
    address.refresh_from_db()
    assert address.floor == "3"


def test_set_default_via_api(auth_client, user):
    create_address(user)
    second = create_address(user)

    response = auth_client.post(reverse("accounts:address-set-default", args=[second.pk]))

    assert response.status_code == 200
    assert response.json()["is_default"] is True


@pytest.mark.django_db
def test_addresses_require_login(api_client):
    assert api_client.get(LIST_URL).status_code == 401


@pytest.mark.parametrize("missing", ["floor", "doorbell_name", "latitude"])
def test_floor_doorbell_and_location_are_required(auth_client, missing):
    data = {**ADDRESS, "latitude": 37.9757, "longitude": 23.7339}
    del data[missing]

    assert auth_client.post(LIST_URL, data, format="json").status_code == 400
