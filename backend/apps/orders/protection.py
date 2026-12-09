"""
Protection against automated (bot) orders. Placing an order needs no account,
so without limits a script could flood the stores with fake orders, or use
the "order received" email to send mail from our domain to strangers.

Four layers, checked by OrderCreateView and order_place:
1. A rate limit: 5 placed orders an hour per visitor address (or account).
2. Cloudflare Turnstile: an invisible check that a person is using a browser.
   Not for the mobile app, which orders only logged in (verified email).
3. A honeypot: a form field people can't see; bots fill it in.
4. Limits on the customer: at most 2 orders waiting for the store per phone
   or email, and a block list HQ keeps in admin (services.py).
"""

import json
import logging
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from django.conf import settings
from rest_framework.request import Request
from rest_framework.throttling import SimpleRateThrottle

logger = logging.getLogger(__name__)

TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


class PlacedOrdersThrottle(SimpleRateThrottle):
    """
    "orders" in settings (5/hour), per account or, for guests, per visitor
    address. Unlike DRF's usual throttles, only orders actually placed are
    counted (record()), so a customer whose attempts fail (an address outside
    the zone, an item out of stock) isn't locked out.
    """

    scope = "orders"

    def get_cache_key(self, request: Request, view) -> str:
        user = request.user
        ident = f"user-{user.pk}" if user.is_authenticated else self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}

    def allow_request(self, request: Request, view) -> bool:
        """Only checks; wait() then tells how long until the oldest order drops out."""
        self.key = self.get_cache_key(request, view)
        self.history = self.cache.get(self.key, [])
        self.now = self.timer()
        while self.history and self.history[-1] <= self.now - self.duration:
            self.history.pop()
        return len(self.history) < self.num_requests

    def record(self) -> None:
        """Count one placed order (call after allow_request)."""
        self.history.insert(0, self.now)
        self.cache.set(self.key, self.history, self.duration)


def turnstile_passed(token: str, remote_ip: str | None) -> bool:
    """
    Whether Cloudflare confirms the Turnstile token the checkout page got.
    Always True without a secret key (development, tests).

    If Cloudflare can't be reached, the order goes through (logged): a short
    Cloudflare outage shouldn't stop the café from taking orders, and the other
    layers still apply.
    """
    secret = settings.TURNSTILE_SECRET_KEY
    if not secret:
        return True
    if not token:
        return False
    data = {"secret": secret, "response": token}
    if remote_ip:
        data["remoteip"] = remote_ip
    try:
        with urlopen(TURNSTILE_VERIFY_URL, data=urlencode(data).encode(), timeout=5) as response:
            return bool(json.load(response).get("success"))
    except (URLError, TimeoutError, ValueError):
        logger.warning("Turnstile could not be checked; the order was let through.")
        return True
