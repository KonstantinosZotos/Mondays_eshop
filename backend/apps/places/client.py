"""
Address search with Google Places (Places API (New), REST), for the mobile app.

The websites call Google from the browser with a key that only works on our
own pages. A phone app can't use that key, and a key inside the app could be
copied out of it, so the app asks us and we ask Google, with a server key
that stays in the server's .env (GOOGLE_PLACES_SERVER_KEY).

The results have the same shape as the website's (street, number, city,
postal code, point), and the same billing trick: the suggestions typed in one
search share the app's "session" token, so Google charges once per picked
address instead of per keystroke.
"""

import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings

AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete"
DETAILS_URL = "https://places.googleapis.com/v1/places/"
# Prefer results around Athens, where the stores are (as on the website).
ATHENS_BIAS = {"circle": {"center": {"latitude": 37.98, "longitude": 23.73}, "radius": 30_000.0}}
TIMEOUT_SECONDS = 10


class PlacesError(Exception):
    """Google didn't answer or refused (shown to the customer as "try again")."""


class PlacesUnavailable(PlacesError):
    """No server key configured: there's no address search (pickup still works)."""


def suggest(text: str, *, session: str, language: str) -> list[dict]:
    """Addresses matching what the customer typed, best first."""
    answer = _call(
        AUTOCOMPLETE_URL,
        body={
            "input": text,
            "sessionToken": session,
            "languageCode": language,
            "includedRegionCodes": ["gr"],
            "locationBias": ATHENS_BIAS,
        },
        fields="suggestions.placePrediction.placeId,"
        "suggestions.placePrediction.text,"
        "suggestions.placePrediction.structuredFormat",
    )
    suggestions = []
    for suggestion in answer.get("suggestions", []):
        prediction = suggestion.get("placePrediction")
        if not prediction:
            continue  # a business or query suggestion, not an address
        structured = prediction.get("structuredFormat", {})
        suggestions.append(
            {
                "id": prediction["placeId"],
                "main_text": structured.get("mainText", {}).get("text")
                or prediction.get("text", {}).get("text", ""),
                "secondary_text": structured.get("secondaryText", {}).get("text", ""),
            }
        )
    return suggestions


def place(place_id: str, *, session: str, language: str) -> dict:
    """The picked address: label, point and its parts. Ends the search session."""
    query = urllib.parse.urlencode({"sessionToken": session, "languageCode": language})
    answer = _call(
        f"{DETAILS_URL}{urllib.parse.quote(place_id, safe='')}?{query}",
        fields="formattedAddress,location,addressComponents",
    )
    location = answer.get("location")
    if not location:
        raise PlacesError("The chosen place has no location.")

    def component(kind: str) -> str:
        for part in answer.get("addressComponents", []):
            if kind in part.get("types", []):
                return part.get("longText", "")
        return ""

    return {
        "label": answer.get("formattedAddress", ""),
        "latitude": location["latitude"],
        "longitude": location["longitude"],
        "street": component("route"),
        "street_number": component("street_number"),
        "city": component("locality") or component("administrative_area_level_3"),
        "postal_code": component("postal_code"),
    }


def _call(url: str, *, fields: str, body: dict | None = None) -> dict:
    key = settings.GOOGLE_PLACES_SERVER_KEY
    if not key:
        raise PlacesUnavailable("No Google Places server key.")
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body is not None else None,
        method="POST" if body is not None else "GET",
        headers={
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask": fields,  # only what we use (Google bills by fields)
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        raise PlacesError(f"Google Places answered {error.code}.") from error
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        raise PlacesError("Google Places didn't answer.") from error
