"""Account emails are branded and sent in the customer's language."""

import re

import pytest
from django.core import mail
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.utils import translation

from apps.catalog.pricing import price_line
from apps.catalog.selectors import Menu

pytestmark = pytest.mark.django_db

SIGNUP_URL = "/_allauth/app/v1/auth/signup"


def sign_up(api_client, language: str):
    return api_client.post(
        SIGNUP_URL,
        {
            "email": "eleni@example.com",
            "password": "Coffee-lover-2026",
            "first_name": "Eleni",
            "last_name": "P",
            "phone": "+306912345678",
        },
        format="json",
        HTTP_ACCEPT_LANGUAGE=language,
    )


@pytest.mark.parametrize(
    ("language", "subject", "text"),
    [
        ("el", "Monday's · Ο κωδικός επιβεβαίωσης", "Καλώς ήρθατε στα Monday's!"),
        ("en", "Monday's · Your verification code", "Welcome to Monday's!"),
    ],
)
def test_verification_email_is_branded_and_translated(api_client, language, subject, text):
    sign_up(api_client, language)

    email = mail.outbox[0]
    html = email.alternatives[0][0]
    assert email.subject == subject
    assert text in email.body and text in html
    code = re.search(r"\b[A-Z0-9]{4}-[A-Z0-9]{4}\b", email.body).group()
    assert code in html  # the same code in the plain-text and HTML versions


def test_messages_customers_see_are_translated():
    empty_menu = Menu(store_slug="x", currency="EUR", categories=[])

    with translation.override("el"), pytest.raises(ValidationError) as error:
        price_line(menu=empty_menu, product_id=1)

    assert error.value.messages == ["Το προϊόν δεν υπάρχει στο μενού."]


def test_auth_schema_export_includes_our_signup_fields(capsys):
    call_command("export_auth_schema")

    output = capsys.readouterr().out
    assert '"phone"' in output and '"first_name"' in output
