"""
The xqpos EDS API (v06): https://api.xqpos.io/eds/06/?<endpoint>, one pair
of keys (X4ID + APIKEY) per store. Only what we use: send, load.

Errors become XqposError, which says whether trying again later makes sense
(the POS is offline, a timeout) or not (xqpos refused the order: error 420).
"""

import json
import os
import urllib.error
import urllib.request

from django.conf import settings

from apps.stores.models import Store

TIMEOUT_SECONDS = 30


class XqposError(Exception):
    def __init__(self, message: str, *, retry: bool, not_found: bool = False) -> None:
        super().__init__(message)
        self.retry = retry  # worth trying again later
        self.not_found = not_found  # load: no such order in xqpos (#1060)


def key_name(store: Store) -> str:
    """mondays-agia-paraskevi -> AGIA_PARASKEVI (as in XQPOS_AGIA_PARASKEVI_X4ID)."""
    return store.slug.removeprefix("mondays-").upper().replace("-", "_")


def credentials(store: Store) -> tuple[str, str] | None:
    """The store's X4ID and APIKEY from the environment (the server's .env), if both are set."""
    name = key_name(store)
    x4id = os.environ.get(f"XQPOS_{name}_X4ID", "").strip()
    apikey = os.environ.get(f"XQPOS_{name}_APIKEY", "").strip()
    return (x4id, apikey) if x4id and apikey else None


def call(store: Store, endpoint: str, body: dict | None = None) -> dict:
    """GET (no body) or POST one endpoint; returns the JSON answer or raises XqposError."""
    keys = credentials(store)
    if keys is None:
        raise XqposError(f"No xqpos keys for this store (XQPOS_{key_name(store)}_…).", retry=False)
    request = urllib.request.Request(
        f"{settings.XQPOS_URL}?{endpoint}",
        # Greek as real UTF-8: xqpos doesn't understand \u escapes in text lines.
        data=json.dumps(body, ensure_ascii=False).encode() if body is not None else None,
        method="POST" if body is not None else "GET",
        headers={
            "X4ID": keys[0],
            "APIKEY": keys[1],
            "LANG": "GRE",
            "Content-Type": "application/json; charset=utf-8",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            text = response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        text = " ".join(error.read().decode("utf-8", "replace").split())[:500]
        if error.code == 420:  # xqpos refused the request; the same request will fail again
            raise XqposError(text, retry=False, not_found="#1060" in text) from error
        # 502/503/504: the store's POS is offline or busy. 4xx: wrong keys, ...
        raise XqposError(f"HTTP {error.code}: {text}", retry=error.code >= 500) from error
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        raise XqposError(f"No answer from xqpos: {error}", retry=True) from error
    try:
        return json.loads(text)
    except ValueError as error:
        raise XqposError(f"Unexpected answer: {text[:300]}", retry=True) from error


def send(store: Store, order: dict) -> dict:
    """Save the order in the store's POS (send?exit: answers once it is saved)."""
    return call(store, "send?exit", order)


def load_by_ref(store: Store, ref: str) -> dict | None:
    """The order we sent with this reference (our order number), or None if xqpos has none."""
    try:
        return call(store, f"load?ref={ref}")
    except XqposError as error:
        if error.not_found:
            return None
        raise
