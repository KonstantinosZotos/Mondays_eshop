"""Protection against automated orders (apps/orders/protection.py)."""

import json
from io import BytesIO
from unittest import mock
from urllib.error import URLError

import pytest
import time_machine

from apps.orders.models import BlockedCustomer, Order, OrderStatus

from .test_place_order import NOON, URL, checkout, freddo  # noqa: F401  (freddo: a fixture)

pytestmark = pytest.mark.django_db


def customer(n: int) -> dict:
    """A different customer each time, so only the address limit applies."""
    return {"name": "Maria", "email": f"maria{n}@example.com", "phone": f"69123456{n:02}"}


def place(client, freddo, **overrides):  # noqa: F811
    return client.post(URL, checkout(freddo, **overrides), format="json")


# --- 1. Orders per hour ----------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_five_orders_an_hour_from_one_address(api_client, freddo):  # noqa: F811
    for n in range(5):
        assert place(api_client, freddo, customer=customer(n)).status_code == 201

    refused = place(api_client, freddo, customer=customer(5))

    assert refused.status_code == 429
    assert int(refused["Retry-After"]) == 3600
    assert Order.objects.count() == 5


@time_machine.travel(NOON, tick=False)
def test_failed_attempts_dont_count(api_client, freddo):  # noqa: F811
    outside = {**checkout(freddo)["delivery_address"], "latitude": 40.64, "longitude": 22.94}
    for _ in range(6):  # Thessaloniki: outside the zone
        response = place(api_client, freddo, customer=customer(0), delivery_address=outside)
        assert response.json()["code"] == "outside_delivery_zone"

    assert place(api_client, freddo, customer=customer(0)).status_code == 201


@time_machine.travel(NOON, tick=False)
def test_the_same_checkout_sent_again_after_the_limit_gets_its_order(api_client, freddo):  # noqa: F811
    for n in range(4):
        place(api_client, freddo, customer=customer(n))
    fifth = checkout(freddo, customer=customer(4))
    assert api_client.post(URL, fifth, format="json").status_code == 201

    again = api_client.post(URL, fifth, format="json")

    assert again.status_code == 200
    assert Order.objects.count() == 5


# --- 2. Cloudflare Turnstile ------------------------------------------------------------


def cloudflare_says(success: bool):
    return mock.patch(
        "apps.orders.protection.urlopen",
        return_value=BytesIO(json.dumps({"success": success}).encode()),
    )


@time_machine.travel(NOON, tick=False)
def test_turnstile_token_is_checked_with_cloudflare(api_client, freddo, settings):  # noqa: F811
    settings.TURNSTILE_SECRET_KEY = "secret"

    with cloudflare_says(False):
        refused = place(api_client, freddo, turnstile_token="bad")
    with cloudflare_says(True) as asked:
        placed = place(api_client, freddo, turnstile_token="good")

    assert refused.status_code == 400
    assert refused.json()["code"] == "bot_check_failed"
    assert placed.status_code == 201
    sent = asked.call_args.kwargs["data"].decode()
    assert "secret=secret" in sent and "response=good" in sent


@time_machine.travel(NOON, tick=False)
def test_without_a_token_the_order_is_refused(api_client, freddo, settings):  # noqa: F811
    settings.TURNSTILE_SECRET_KEY = "secret"

    response = place(api_client, freddo)

    assert response.json()["code"] == "bot_check_failed"
    assert not Order.objects.exists()


@time_machine.travel(NOON, tick=False)
def test_orders_go_through_when_cloudflare_cannot_be_reached(api_client, freddo, settings):  # noqa: F811
    settings.TURNSTILE_SECRET_KEY = "secret"

    with mock.patch("apps.orders.protection.urlopen", side_effect=URLError("down")):
        response = place(api_client, freddo, turnstile_token="token")

    assert response.status_code == 201


@time_machine.travel(NOON, tick=False)
def test_a_resent_checkout_is_not_checked_again(api_client, freddo, settings):  # noqa: F811
    settings.TURNSTILE_SECRET_KEY = "secret"
    data = checkout(freddo, turnstile_token="token")
    with cloudflare_says(True):
        api_client.post(URL, data, format="json")

    # A token works only once; the resent checkout must not need a new one.
    with cloudflare_says(False):
        again = api_client.post(URL, data, format="json")

    assert again.status_code == 200


# --- 3. The honeypot ------------------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_a_filled_in_hidden_field_refuses_the_order(api_client, freddo):  # noqa: F811
    response = place(api_client, freddo, website="http://spam.example")

    assert response.status_code == 400
    assert response.json()["code"] == "rejected"
    assert not Order.objects.exists()


# --- 4. Limits on the customer --------------------------------------------------------


@time_machine.travel(NOON, tick=False)
def test_at_most_two_orders_waiting_per_phone(api_client, freddo):  # noqa: F811
    for email in ("a@example.com", "b@example.com"):
        place(api_client, freddo, customer={"name": "M", "email": email, "phone": "6912345678"})

    third = place(
        api_client, freddo, customer={"name": "M", "email": "c@example.com", "phone": "6912345678"}
    )

    assert third.json()["code"] == "too_many_pending"


@time_machine.travel(NOON, tick=False)
def test_at_most_two_orders_waiting_per_email(api_client, freddo):  # noqa: F811
    maria = {"name": "Maria", "email": "maria@example.com"}
    place(api_client, freddo, customer={**maria, "phone": "6912345678"})
    place(api_client, freddo, customer={**maria, "phone": "6987654321"})

    third = place(
        api_client, freddo, customer={**maria, "email": "MARIA@example.com", "phone": "6911111111"}
    )

    assert third.json()["code"] == "too_many_pending"
    # Once the store answers one, she can order again.
    Order.objects.filter(customer_phone="+306912345678").update(status=OrderStatus.ACCEPTED)
    assert place(api_client, freddo, customer={**maria, "phone": "6911111111"}).status_code == 201


@time_machine.travel(NOON, tick=False)
def test_blocked_phone_or_email_is_refused(api_client, freddo):  # noqa: F811
    BlockedCustomer.objects.create(phone="+306900000000", note="fake orders")
    BlockedCustomer.objects.create(email="Prank@Example.com")

    by_phone = place(api_client, freddo, customer={**customer(1), "phone": "6900000000"})
    by_email = place(api_client, freddo, customer={**customer(2), "email": "prank@example.com"})
    others = place(api_client, freddo, customer=customer(3))

    assert by_phone.json()["code"] == by_email.json()["code"] == "customer_blocked"
    assert others.status_code == 201


def test_blocked_customers_admin_opens(admin_client):
    BlockedCustomer.objects.create(phone="+306900000000")
    assert admin_client.get("/admin/orders/blockedcustomer/").status_code == 200
    assert admin_client.get("/admin/orders/blockedcustomer/add/").status_code == 200


def app_login(api_client, email="eleni@example.com") -> str:
    """Log in like the mobile app (allauth's "app" API): returns the session token."""
    from allauth.account.models import EmailAddress

    from apps.accounts.models import User

    user = User.objects.create_user(email=email, password="Freddo-espresso-2026")
    EmailAddress.objects.create(user=user, email=email, primary=True, verified=True)
    response = api_client.post(
        "/_allauth/app/v1/auth/login",
        {"email": email, "password": "Freddo-espresso-2026"},
        format="json",
    )
    assert response.status_code == 200
    return response.json()["meta"]["session_token"]


@time_machine.travel(NOON, tick=False)
def test_the_app_orders_without_turnstile_when_logged_in(api_client, freddo, settings):  # noqa: F811
    settings.TURNSTILE_SECRET_KEY = "secret"
    token = app_login(api_client)

    with cloudflare_says(False) as asked:
        response = api_client.post(URL, checkout(freddo), format="json", HTTP_X_SESSION_TOKEN=token)

    assert response.status_code == 201
    assert Order.objects.get().user.email == "eleni@example.com"
    asked.assert_not_called()  # Cloudflare isn't even asked


@time_machine.travel(NOON, tick=False)
def test_website_logins_still_need_turnstile(api_client, freddo, settings):  # noqa: F811
    from apps.accounts.models import User

    settings.TURNSTILE_SECRET_KEY = "secret"
    api_client.force_login(User.objects.create_user(email="web@example.com", password="x"))

    response = place(api_client, freddo)  # logged in with the cookie, no token

    assert response.json()["code"] == "bot_check_failed"
    assert not Order.objects.exists()
