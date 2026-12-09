"""Address search for the app. Google is never called: urlopen is replaced."""

import io
import json
import urllib.error

import pytest
from django.urls import reverse

from apps.places import client

pytestmark = pytest.mark.django_db

SUGGESTIONS = reverse("places:suggestions")
SESSION = "3f2b9c1e-session"


def detail_url(place_id: str) -> str:
    return reverse("places:detail", args=[place_id])


class FakeGoogle:
    """Records the requests and answers like Places API (New)."""

    def __init__(self, monkeypatch, answer: dict | Exception):
        self.requests: list = []
        self.answer = answer
        monkeypatch.setattr(client.urllib.request, "urlopen", self.urlopen)

    def urlopen(self, request, timeout):
        self.requests.append(request)
        if isinstance(self.answer, Exception):
            raise self.answer
        return io.BytesIO(json.dumps(self.answer).encode())


@pytest.fixture(autouse=True)
def server_key(settings):
    settings.GOOGLE_PLACES_SERVER_KEY = "server-key"


GOOGLE_SUGGESTIONS = {
    "suggestions": [
        {
            "placePrediction": {
                "placeId": "ChIJ-ermou-10-id",
                "text": {"text": "Ermou 10, Athina, Greece"},
                "structuredFormat": {
                    "mainText": {"text": "Ermou 10"},
                    "secondaryText": {"text": "Athina, Greece"},
                },
            }
        },
        {"queryPrediction": {"text": {"text": "ermou cafes"}}},  # not an address: skipped
    ]
}

GOOGLE_PLACE = {
    "formattedAddress": "Ermou 10, Athina 105 63, Greece",
    "location": {"latitude": 37.9757, "longitude": 23.7339},
    "addressComponents": [
        {"longText": "10", "types": ["street_number"]},
        {"longText": "Ermou", "types": ["route"]},
        {"longText": "Athina", "types": ["locality", "political"]},
        {"longText": "105 63", "types": ["postal_code"]},
    ],
}


def test_suggestions_come_from_google_with_the_session_and_language(auth_client, monkeypatch):
    google = FakeGoogle(monkeypatch, GOOGLE_SUGGESTIONS)

    response = auth_client.get(
        SUGGESTIONS, {"q": "ermou 10", "session": SESSION}, HTTP_ACCEPT_LANGUAGE="en"
    )

    assert response.status_code == 200
    assert response.json() == [
        {"id": "ChIJ-ermou-10-id", "main_text": "Ermou 10", "secondary_text": "Athina, Greece"}
    ]
    request = google.requests[0]
    assert request.get_header("X-goog-api-key") == "server-key"
    body = json.loads(request.data)
    assert body["input"] == "ermou 10"
    assert body["sessionToken"] == SESSION  # Google bills the search once
    assert body["languageCode"] == "en"
    assert body["includedRegionCodes"] == ["gr"]


def test_a_picked_address_has_its_parts_and_point(auth_client, monkeypatch):
    google = FakeGoogle(monkeypatch, GOOGLE_PLACE)

    response = auth_client.get(detail_url("ChIJ-ermou-10-id"), {"session": SESSION})

    assert response.status_code == 200
    assert response.json() == {
        "label": "Ermou 10, Athina 105 63, Greece",
        "latitude": 37.9757,
        "longitude": 23.7339,
        "street": "Ermou",
        "street_number": "10",
        "city": "Athina",
        "postal_code": "105 63",
    }
    assert google.requests[0].full_url.startswith(
        "https://places.googleapis.com/v1/places/ChIJ-ermou-10-id?sessionToken=3f2b9c1e-session"
    )
    # Only the fields we use: Google bills by the fields asked for.
    assert google.requests[0].get_header("X-goog-fieldmask") == (
        "formattedAddress,location,addressComponents"
    )


def test_short_searches_dont_call_google(auth_client, monkeypatch):
    google = FakeGoogle(monkeypatch, GOOGLE_SUGGESTIONS)

    response = auth_client.get(SUGGESTIONS, {"q": "er", "session": SESSION})

    assert response.json() == []
    assert google.requests == []


def test_only_logged_in_customers_can_search(api_client, monkeypatch):
    google = FakeGoogle(monkeypatch, GOOGLE_SUGGESTIONS)

    response = api_client.get(SUGGESTIONS, {"q": "ermou 10", "session": SESSION})

    assert response.status_code in (401, 403)
    assert google.requests == []


def test_without_a_server_key_there_is_no_search(auth_client, settings, monkeypatch):
    settings.GOOGLE_PLACES_SERVER_KEY = ""
    google = FakeGoogle(monkeypatch, GOOGLE_SUGGESTIONS)

    response = auth_client.get(SUGGESTIONS, {"q": "ermou 10", "session": SESSION})

    assert response.status_code == 503
    assert google.requests == []


@pytest.mark.parametrize(
    "failure",
    [
        urllib.error.HTTPError("url", 403, "Forbidden", {}, io.BytesIO(b"{}")),
        urllib.error.URLError("no network"),
        TimeoutError(),
    ],
)
def test_google_failures_answer_bad_gateway(auth_client, monkeypatch, failure):
    FakeGoogle(monkeypatch, failure)

    response = auth_client.get(SUGGESTIONS, {"q": "ermou 10", "session": SESSION})

    assert response.status_code == 502


@pytest.mark.parametrize("place_id", ["short", "has spaces in it", "odd:chars;drop-table"])
def test_odd_place_ids_are_refused_without_calling_google(auth_client, monkeypatch, place_id):
    google = FakeGoogle(monkeypatch, GOOGLE_PLACE)

    response = auth_client.get(detail_url(place_id), {"session": SESSION})

    assert response.status_code == 404
    assert google.requests == []


def test_the_session_must_look_like_one(auth_client, monkeypatch):
    FakeGoogle(monkeypatch, GOOGLE_SUGGESTIONS)

    response = auth_client.get(SUGGESTIONS, {"q": "ermou 10", "session": "bad session!"})

    assert response.status_code == 400
