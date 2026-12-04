"""
Opening-hours rules. These use unsaved model objects, so they need no
database and run in milliseconds.
"""

from datetime import date, datetime, time, timedelta

import pytest

from apps.stores.hours import STORE_TIMEZONE, end_of_business_day, is_open_at, next_opening
from apps.stores.models import OpeningHours, SpecialHours, Weekday

# A known week: Monday 7 December 2026 to Sunday 13 December 2026.
MONDAY = date(2026, 12, 7)
FRIDAY = date(2026, 12, 11)
SATURDAY = date(2026, 12, 12)


def at(day: date, hour: int, minute: int = 0) -> datetime:
    """A moment in Athens time."""
    return datetime.combine(day, time(hour, minute), tzinfo=STORE_TIMEZONE)


def hours(weekday: int, opens: str, closes: str) -> OpeningHours:
    return OpeningHours(
        weekday=weekday, opens_at=time.fromisoformat(opens), closes_at=time.fromisoformat(closes)
    )


def test_reference_dates_are_the_expected_weekdays():
    assert MONDAY.weekday() == Weekday.MONDAY
    assert FRIDAY.weekday() == Weekday.FRIDAY


@pytest.mark.parametrize(
    ("hour", "minute", "expected"),
    [
        (6, 59, False),  # before opening
        (7, 0, True),  # opening minute counts as open
        (14, 0, True),
        (20, 59, True),
        (21, 0, False),  # closing minute counts as closed
    ],
)
def test_simple_day(hour, minute, expected):
    weekly = [hours(Weekday.MONDAY, "07:00", "21:00")]

    assert is_open_at(at(MONDAY, hour, minute), weekly, []) is expected


def test_split_shift_is_closed_in_the_gap():
    weekly = [hours(Weekday.MONDAY, "07:00", "15:00"), hours(Weekday.MONDAY, "17:00", "23:00")]

    assert is_open_at(at(MONDAY, 10), weekly, [])
    assert not is_open_at(at(MONDAY, 16), weekly, [])
    assert is_open_at(at(MONDAY, 18), weekly, [])


def test_hours_past_midnight_belong_to_the_previous_day():
    weekly = [hours(Weekday.FRIDAY, "18:00", "02:00")]

    assert is_open_at(at(FRIDAY, 23), weekly, [])
    assert is_open_at(at(SATURDAY, 1, 30), weekly, [])  # still Friday's shift
    assert not is_open_at(at(SATURDAY, 2, 0), weekly, [])
    assert not is_open_at(at(FRIDAY, 1, 30), weekly, [])  # Thursday has no hours


def test_special_closed_day_overrides_weekly_hours():
    weekly = [hours(Weekday.MONDAY, "07:00", "21:00")]
    special = [SpecialHours(date=MONDAY, is_closed=True)]

    assert not is_open_at(at(MONDAY, 12), weekly, special)


def test_special_hours_replace_weekly_hours_for_that_date():
    weekly = [hours(Weekday.MONDAY, "07:00", "21:00")]
    special = [SpecialHours(date=MONDAY, opens_at=time(10), closes_at=time(14))]

    assert not is_open_at(at(MONDAY, 8), weekly, special)
    assert is_open_at(at(MONDAY, 12), weekly, special)
    assert not is_open_at(at(MONDAY, 15), weekly, special)


def test_next_opening_later_today():
    weekly = [hours(Weekday.MONDAY, "07:00", "21:00")]

    assert next_opening(at(MONDAY, 5), weekly, []) == at(MONDAY, 7)


def test_next_opening_skips_closed_days():
    weekly = [hours(Weekday.MONDAY, "07:00", "21:00"), hours(Weekday.FRIDAY, "08:00", "20:00")]

    assert next_opening(at(MONDAY, 22), weekly, []) == at(FRIDAY, 8)


def test_next_opening_skips_special_closed_day():
    weekly = [hours(day, "07:00", "21:00") for day in Weekday.values]
    tuesday = date(2026, 12, 8)
    special = [SpecialHours(date=tuesday, is_closed=True)]

    assert next_opening(at(MONDAY, 22), weekly, special) == at(date(2026, 12, 9), 7)


def test_next_opening_is_none_without_any_hours():
    assert next_opening(at(MONDAY, 12), [], []) is None


# --- End of the business day (default "out of stock until") ------------------------

SPLIT_SHIFT = [hours(Weekday.MONDAY, "07:00", "15:00"), hours(Weekday.MONDAY, "17:00", "23:00")]


@pytest.mark.parametrize(
    ("moment", "expected"),
    [
        (at(MONDAY, 10), at(MONDAY, 23)),  # in the first shift: end of the last one
        (at(MONDAY, 16), at(MONDAY, 23)),  # between shifts: same
        (at(MONDAY, 23, 30), at(MONDAY + timedelta(days=1), 0)),  # after closing: midnight
    ],
)
def test_end_of_business_day(moment, expected):
    assert end_of_business_day(moment, SPLIT_SHIFT, []) == expected


def test_end_of_business_day_after_midnight_is_the_night_shift_end():
    friday_night = [hours(Weekday.FRIDAY, "18:00", "02:00")]

    assert end_of_business_day(at(SATURDAY, 1), friday_night, []) == at(SATURDAY, 2)
