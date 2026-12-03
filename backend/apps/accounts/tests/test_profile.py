import pytest
from django.urls import reverse

from apps.accounts import services
from apps.accounts.models import Address, User

ME_URL = reverse("accounts:me")
DELETE_URL = reverse("accounts:me-delete")


def test_get_profile(auth_client, user):
    response = auth_client.get(ME_URL)

    assert response.status_code == 200
    assert response.json()["email"] == user.email
    assert response.json()["phone"] == "+306912345678"


def test_update_profile(auth_client, user):
    response = auth_client.patch(
        ME_URL, {"first_name": "Marianna", "preferred_language": "en"}, format="json"
    )

    assert response.status_code == 200
    user.refresh_from_db()
    assert user.first_name == "Marianna"
    assert user.preferred_language == "en"


def test_email_cannot_be_changed_through_profile(auth_client, user):
    auth_client.patch(ME_URL, {"email": "hacker@example.com"}, format="json")

    user.refresh_from_db()
    assert user.email == "maria@example.com"


def test_invalid_phone_is_rejected(auth_client):
    response = auth_client.patch(ME_URL, {"phone": "12"}, format="json")

    assert response.status_code == 400
    assert "phone" in response.json()


def test_delete_account_requires_correct_password(auth_client, user):
    response = auth_client.post(DELETE_URL, {"password": "wrong"}, format="json")

    assert response.status_code == 400
    assert User.objects.filter(pk=user.pk).exists()


def test_delete_account_removes_user_and_addresses(auth_client, user):
    services.address_create(
        user=user,
        data={"street": "Ermou", "street_number": "1", "city": "Athens", "postal_code": "10563"},
    )

    response = auth_client.post(DELETE_URL, {"password": "Coffee-lover-2026"}, format="json")

    assert response.status_code == 204
    assert not User.objects.filter(pk=user.pk).exists()
    assert not Address.objects.filter(user_id=user.pk).exists()


@pytest.mark.django_db
def test_delete_account_requires_login(api_client):
    response = api_client.post(DELETE_URL, {"password": "x"}, format="json")

    assert response.status_code == 401
