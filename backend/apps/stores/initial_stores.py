"""
The real Mondays stores, loaded once with:  python manage.py load_initial_stores

Coordinates come from the stores' Google Maps pages. Opening hours are
PLACEHOLDERS: correct them in Django admin.
Delivery zones start as 4 km circles until the real areas are drawn.
"""

from datetime import time

from .models import Weekday

ZONE_RADIUS_M = 4000

# Placeholder hours for every day: correct per store in admin.
PLACEHOLDER_HOURS = [(day, time(7, 0), time(21, 0)) for day in Weekday.values]

INITIAL_STORES = [
    {
        "slug": "mondays-kallithea",
        "name_el": "Monday's Καλλιθέα",
        "name_en": "Monday's Kallithea",
        "address": "Σιβιτανίδου 16, Καλλιθέα 176 76",
        "phone": "+302109519775",
        "latitude": 37.9579776,
        "longitude": 23.6999751,
    },
    {
        "slug": "mondays-tavros",
        "name_el": "Monday's Ταύρος",
        "name_en": "Monday's Tavros",
        "address": "Πειραιώς 214, Ταύρος Αττικής 177 78",
        "phone": "+302103421206",
        "latitude": 37.9671503,
        "longitude": 23.6958382,
    },
    {
        "slug": "mondays-agia-paraskevi",
        "name_el": "Monday's Αγ. Παρασκευή",
        "name_en": "Monday's Agia Paraskevi",
        "address": "Ανθυπολοχαγού Τασσοπούλου 1, Αγ. Παρασκευή 153 42",
        "phone": "+302114157246",
        "latitude": 38.005735,
        "longitude": 23.827828,
    },
]
