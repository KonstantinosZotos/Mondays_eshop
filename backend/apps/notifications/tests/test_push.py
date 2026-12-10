"""Order notifications to the app (push.py). Expo is never called: urlopen is replaced."""

import io
import json
from datetime import timedelta

import pytest
from django.tasks import default_task_backend
from django.urls import reverse
from django.utils import timezone

from apps.notifications import push
from apps.notifications.models import PushDevice, PushSettings
from apps.notifications.push import push_order_update
from apps.orders import workflow
from apps.orders.tests.factories import make_order

pytestmark = pytest.mark.django_db

DEVICES = reverse("notifications:devices")
TOKEN = "ExponentPushToken[abcdefghij0123456789]"


@pytest.fixture(autouse=True)
def _clear_tasks():
    default_task_backend.clear()


def queued_pushes() -> list[str]:
    return [r.args[1] for r in default_task_backend.results if r.task.name == "send_order_push"]


class FakeExpo:
    """Records what was sent and answers like Expo's push API."""

    def __init__(self, monkeypatch, uninstalled=(), fail=False):
        self.sent: list = []
        self.uninstalled = set(uninstalled)  # tokens whose app is gone
        self.fail = fail
        monkeypatch.setattr(push.urllib.request, "urlopen", self.urlopen)

    def urlopen(self, request, timeout):
        if self.fail:
            raise push.urllib.error.URLError("down")
        messages = json.loads(request.data)
        self.sent.extend(messages)
        # One ticket per message, in the same order (as Expo answers).
        tickets = [
            {"status": "error", "message": "gone", "details": {"error": "DeviceNotRegistered"}}
            if message["to"] in self.uninstalled
            else {"status": "ok", "id": str(i)}
            for i, message in enumerate(messages)
        ]
        return io.BytesIO(json.dumps({"data": tickets}).encode())


@pytest.fixture
def staff(django_user_model):
    return django_user_model.objects.create_user(email="staff@mondayscafe.gr", password="x")


def accepted_order(user, language="el", fulfilment="delivery"):
    order = make_order(user=user, language=language, fulfilment=fulfilment, status="accepted")
    order.estimated_at = timezone.now() + timedelta(minutes=20)
    order.save()
    return order


# --- Registering phones -------------------------------------------------------------------


def test_the_app_registers_its_phone(auth_client, user):
    response = auth_client.post(DEVICES, {"token": TOKEN, "platform": "ios"}, format="json")

    assert response.status_code == 204
    assert PushDevice.objects.get().user == user


def test_a_phone_belongs_to_whoever_logged_in_last(auth_client, user, django_user_model):
    other = django_user_model.objects.create_user(email="other@example.com", password="x")
    PushDevice.objects.create(user=other, token=TOKEN, platform="android")

    auth_client.post(DEVICES, {"token": TOKEN, "platform": "android"}, format="json")

    assert PushDevice.objects.get().user == user


def test_logging_out_removes_the_phone(auth_client, user):
    PushDevice.objects.create(user=user, token=TOKEN, platform="ios")

    response = auth_client.post(
        reverse("notifications:devices-remove"), {"token": TOKEN}, format="json"
    )

    assert response.status_code == 204
    assert not PushDevice.objects.exists()


def test_only_expo_tokens_are_accepted(auth_client):
    response = auth_client.post(DEVICES, {"token": "not-a-token", "platform": "ios"}, format="json")

    assert response.status_code == 400


def test_registering_needs_a_login(api_client):
    response = api_client.post(DEVICES, {"token": TOKEN, "platform": "ios"}, format="json")

    assert response.status_code in (401, 403)


# --- Which updates notify -----------------------------------------------------------------


def test_status_changes_of_customers_orders_queue_a_notification(
    user, staff, django_capture_on_commit_callbacks
):
    order = make_order(user=user)
    guest = make_order()
    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_accept(order=order, actor=staff, minutes=20)
        workflow.order_change_estimate(order=order, actor=staff, minutes=30)
        workflow.order_mark_out_for_delivery(order=order, actor=staff)
        workflow.order_accept(order=guest, actor=staff, minutes=20)  # a guest: no app

    assert queued_pushes() == ["accepted", "estimate_changed", "out_for_delivery"]


def test_admin_settings_decide_which_updates_notify(user, monkeypatch):
    expo = FakeExpo(monkeypatch)
    PushDevice.objects.create(user=user, token=TOKEN, platform="ios")
    order = accepted_order(user)

    assert push_order_update(order_id=order.id, event="estimate_changed") == 0  # off by default
    settings_row = PushSettings.load()
    settings_row.estimate_changed = True
    settings_row.accepted = False
    settings_row.save()
    assert push_order_update(order_id=order.id, event="accepted") == 0
    assert push_order_update(order_id=order.id, event="estimate_changed") == 1
    assert len(expo.sent) == 1


# --- What is sent -------------------------------------------------------------------------


def test_accepted_says_when_in_the_orders_language(user, monkeypatch):
    expo = FakeExpo(monkeypatch)
    PushDevice.objects.create(user=user, token=TOKEN, platform="ios")
    order = accepted_order(user, language="el")
    time = timezone.localtime(order.estimated_at).strftime("%H:%M")

    push_order_update(order_id=order.id, event="accepted")

    message = expo.sent[0]
    assert message["to"] == TOKEN
    assert message["title"] == order.store.name
    assert (
        message["body"]
        == f"Το {order.store.name} αποδέχτηκε την παραγγελία σας · έρχεται γύρω στις {time}"
    )
    assert message["data"] == {"order": str(order.public_id)}  # the app opens this order
    assert message["channelId"] == "orders"


def test_english_pickup_order(user, monkeypatch):
    expo = FakeExpo(monkeypatch)
    PushDevice.objects.create(user=user, token=TOKEN, platform="android")
    order = accepted_order(user, language="en", fulfilment="pickup")

    push_order_update(order_id=order.id, event="ready")

    assert expo.sent[0]["body"] == "Your order is ready for pickup."


def test_uninstalled_apps_are_forgotten(user, monkeypatch):
    other = "ExponentPushToken[zyxwvutsrq9876543210]"
    FakeExpo(monkeypatch, uninstalled=[TOKEN])
    PushDevice.objects.create(user=user, token=TOKEN, platform="ios")
    PushDevice.objects.create(user=user, token=other, platform="android")
    order = accepted_order(user)

    push_order_update(order_id=order.id, event="accepted")

    assert list(PushDevice.objects.values_list("token", flat=True)) == [other]


def test_expo_being_down_doesnt_fail(user, monkeypatch):
    FakeExpo(monkeypatch, fail=True)
    PushDevice.objects.create(user=user, token=TOKEN, platform="ios")
    order = accepted_order(user)

    assert push_order_update(order_id=order.id, event="accepted") == 1
    assert PushDevice.objects.exists()  # kept: it's Expo that failed, not the phone
