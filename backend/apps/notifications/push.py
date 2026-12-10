"""
Order notifications to the customer's phones, through Expo's push service
(https://docs.expo.dev/push-notifications/sending-notifications/). Expo
passes them on to Apple (iPhones) and Google (Android).

- One message per phone of the order's customer, in the order's language.
- Expo answers per message: a phone whose app was uninstalled comes back as
  "DeviceNotRegistered", and is forgotten.
- Which updates notify is set in admin (PushSettings).
"""

import json
import logging
import urllib.error
import urllib.request

from django.conf import settings
from django.utils import timezone, translation
from django.utils.translation import gettext as _

from apps.orders.models import Order
from apps.orders.selectors import order_get_by_id

from .models import PushDevice, PushSettings

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
TIMEOUT_SECONDS = 10
EVENTS = {
    "accepted",
    "ready",
    "out_for_delivery",
    "rejected",
    "not_responded",
    "cancelled",
    "estimate_changed",
    "completed",
}


def message_text(order: Order, event: str) -> str:
    """The notification's text, in the active language."""
    store = order.store.name
    # In the stores' time zone (TIME_ZONE, Athens), as on the order screen.
    time = timezone.localtime(order.estimated_at).strftime("%H:%M") if order.estimated_at else ""
    delivery = order.fulfilment == "delivery"
    texts = {
        "accepted": (
            _("%(store)s accepted your order · arrives around %(time)s")
            if delivery
            else _("%(store)s accepted your order · ready around %(time)s")
        ),
        "ready": _("Your order is ready for pickup."),
        "out_for_delivery": _("Your order is on its way."),
        "rejected": _("Sorry, %(store)s can't take your order."),
        "not_responded": _("%(store)s didn't respond in time, so the order was cancelled."),
        "cancelled": _("Your order was cancelled."),
        "estimate_changed": _("New time for your order: %(time)s"),
        "completed": _("Your order is complete. Enjoy!"),
    }
    return texts[event] % {"store": store, "time": time}


def push_order_update(*, order_id: int, event: str) -> int:
    """Notify the order's customer if this update notifies; returns the number of phones."""
    if event not in EVENTS or not PushSettings.load().sends(event):
        return 0
    order = order_get_by_id(order_id=order_id)
    if order.user_id is None:
        return 0  # a guest order: no app to notify
    devices = list(PushDevice.objects.filter(user_id=order.user_id))
    if not devices:
        return 0

    with translation.override(order.language):
        title = order.store.name
        body = message_text(order, event)
    messages = [
        {
            "to": device.token,
            "title": title,
            "body": body,
            # The app opens this order when the notification is tapped.
            "data": {"order": str(order.public_id)},
            "sound": "default",
            "channelId": "orders",  # Android: the app's "Orders" notification channel
            "priority": "high",
        }
        for device in devices
    ]
    tickets = _send(messages)
    gone = [
        device.token
        for device, ticket in zip(devices, tickets, strict=False)
        if ticket.get("status") == "error"
        and ticket.get("details", {}).get("error") == "DeviceNotRegistered"
    ]
    if gone:
        PushDevice.objects.filter(token__in=gone).delete()
    for ticket in tickets:
        if ticket.get("status") == "error":
            logger.warning("Push to a phone failed: %s", ticket.get("message"))
    return len(devices)


def _send(messages: list[dict]) -> list[dict]:
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if settings.EXPO_ACCESS_TOKEN:  # set when "enhanced push security" is on at expo.dev
        headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
    request = urllib.request.Request(
        EXPO_PUSH_URL, data=json.dumps(messages).encode(), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return json.loads(response.read()).get("data", [])
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        # A missed notification isn't worth failing over: the app shows the
        # status anyway, and the email still goes out.
        logger.warning("Expo's push service didn't answer: %s", error)
        return []
