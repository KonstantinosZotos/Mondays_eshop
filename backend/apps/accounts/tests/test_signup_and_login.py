"""
End-to-end tests of signup and login through allauth's mobile app API.

These check that our configuration works: extra signup fields, mandatory email
verification by code, and that the resulting token opens our own endpoints.
"""

import re

import pytest
from allauth.account.models import EmailAddress
from django.urls import reverse

from apps.accounts.models import User

SIGNUP_URL = "/_allauth/app/v1/auth/signup"
LOGIN_URL = "/_allauth/app/v1/auth/login"
VERIFY_EMAIL_URL = "/_allauth/app/v1/auth/email/verify"

SIGNUP_DATA = {
    "email": "eleni@example.com",
    "password": "Freddo-espresso-2026",
    "first_name": "Eleni",
    "last_name": "Georgiou",
    "phone": "6912345678",
}


def _code_from_email(body: str) -> str:
    """Pull the verification code (e.g. "KRDQ-GHVK") out of the email text."""
    match = re.search(r"\b[A-Z0-9]{4}-[A-Z0-9]{4}\b", body)
    assert match, f"No verification code found in email:\n{body}"
    return match.group()


@pytest.mark.django_db
def test_signup_requires_email_verification_then_logs_in(api_client, mailoutbox):
    # 1. Sign up: the account is created, but the user is not logged in yet.
    response = api_client.post(SIGNUP_URL, SIGNUP_DATA, format="json")
    assert response.status_code == 401
    flows = {flow["id"]: flow for flow in response.json()["data"]["flows"]}
    assert flows["verify_email"]["is_pending"] is True
    pending_token = response.json()["meta"]["session_token"]

    # The extra signup fields were saved; the phone is stored internationally.
    user = User.objects.get(email="eleni@example.com")
    assert (user.first_name, user.last_name) == ("Eleni", "Georgiou")
    assert str(user.phone) == "+306912345678"
    assert user.preferred_language == "el"

    # 2. A verification email with a code was sent.
    assert len(mailoutbox) == 1
    code = _code_from_email(mailoutbox[0].body)

    # 3. Entering the code logs the user in and returns a session token.
    response = api_client.post(
        VERIFY_EMAIL_URL,
        {"key": code},
        format="json",
        HTTP_X_SESSION_TOKEN=pending_token,
    )
    assert response.status_code == 200
    token = response.json()["meta"]["session_token"]

    # 4. The token opens our own API.
    response = api_client.get(reverse("accounts:me"), HTTP_X_SESSION_TOKEN=token)
    assert response.status_code == 200
    assert response.json()["email"] == "eleni@example.com"


@pytest.mark.django_db
def test_signup_without_phone_is_rejected(api_client):
    data = {key: value for key, value in SIGNUP_DATA.items() if key != "phone"}

    response = api_client.post(SIGNUP_URL, data, format="json")

    assert response.status_code == 400
    assert not User.objects.filter(email="eleni@example.com").exists()


@pytest.mark.django_db
def test_signup_with_invalid_phone_is_rejected(api_client):
    response = api_client.post(SIGNUP_URL, {**SIGNUP_DATA, "phone": "123"}, format="json")

    assert response.status_code == 400


@pytest.mark.django_db
def test_login_with_unverified_email_sends_new_code_instead_of_logging_in(api_client, mailoutbox):
    # An account whose email was never verified (e.g. the user closed the app
    # before entering the code, and comes back later).
    user = User.objects.create_user(email="eleni@example.com", password="Freddo-espresso-2026")
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=False)

    response = api_client.post(
        LOGIN_URL,
        {"email": "eleni@example.com", "password": "Freddo-espresso-2026"},
        format="json",
    )

    assert response.status_code == 401
    assert response.json()["meta"]["is_authenticated"] is False
    flows = {flow["id"]: flow for flow in response.json()["data"]["flows"]}
    assert flows["verify_email"]["is_pending"] is True
    assert len(mailoutbox) == 1  # a fresh code was sent


@pytest.mark.django_db
def test_protected_endpoint_without_login_returns_401(api_client):
    response = api_client.get(reverse("accounts:me"))

    assert response.status_code == 401


@pytest.mark.django_db
def test_invalid_session_token_returns_401(api_client):
    response = api_client.get(reverse("accounts:me"), HTTP_X_SESSION_TOKEN="not-a-real-token")

    assert response.status_code == 401
