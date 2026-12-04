"""
Opening-hours calculations, as plain functions without database queries.

They receive the store's opening-hours rows and answer "is it open at this
moment?" and "when does it open next?". Keeping them free of queries makes
them fast and easy to test with any date and time.

Rules:
- All calculations use the stores' local time (Europe/Athens), including the
  summer/winter time change.
- A period whose closing time is earlier than its opening time ends the next
  day: Friday 18:00-02:00 means open until Saturday 02:00.
- If a date has special hours, they replace that date's weekly hours.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings

from .models import OpeningHours, SpecialHours

STORE_TIMEZONE = ZoneInfo(settings.TIME_ZONE)


@dataclass(frozen=True, order=True)
class Period:
    """One continuous opening period, e.g. Friday 18:00 to Saturday 02:00."""

    start: datetime
    end: datetime

    def contains(self, moment: datetime) -> bool:
        return self.start <= moment < self.end


def periods_on(
    day: date,
    weekly: Iterable[OpeningHours],
    special: Iterable[SpecialHours],
) -> list[Period]:
    """The opening periods that start on `day`, earliest first."""
    special_rows = [row for row in special if row.date == day]
    if special_rows:
        if any(row.is_closed for row in special_rows):
            return []
        times = [(row.opens_at, row.closes_at) for row in special_rows]
    else:
        times = [(row.opens_at, row.closes_at) for row in weekly if row.weekday == day.weekday()]
    return sorted(_period(day, opens, closes) for opens, closes in times)


def is_open_at(
    moment: datetime,
    weekly: Iterable[OpeningHours],
    special: Iterable[SpecialHours],
) -> bool:
    local = moment.astimezone(STORE_TIMEZONE)
    weekly, special = list(weekly), list(special)
    # Also check yesterday's periods: one may run past midnight into today.
    for day in (local.date() - timedelta(days=1), local.date()):
        if any(period.contains(local) for period in periods_on(day, weekly, special)):
            return True
    return False


def next_opening(
    moment: datetime,
    weekly: Iterable[OpeningHours],
    special: Iterable[SpecialHours],
    days_ahead: int = 7,
) -> datetime | None:
    """When the store next opens after `moment` (None if not within `days_ahead`)."""
    local = moment.astimezone(STORE_TIMEZONE)
    weekly, special = list(weekly), list(special)
    for offset in range(days_ahead + 1):
        for period in periods_on(local.date() + timedelta(days=offset), weekly, special):
            if period.start > local:
                return period.start
    return None


def end_of_business_day(
    moment: datetime,
    weekly: Iterable[OpeningHours],
    special: Iterable[SpecialHours],
) -> datetime:
    """
    When the store's current working day ends: the closing time of its last
    period today. Used as the default "out of stock until".

    - Inside a period that started yesterday (01:00 in an 18:00-02:00 shift),
      it is that period's end.
    - After the last period of the day (or on a closed day), it is midnight.
    """
    local = moment.astimezone(STORE_TIMEZONE)
    weekly, special = list(weekly), list(special)
    yesterday = local.date() - timedelta(days=1)
    for period in periods_on(yesterday, weekly, special):
        if period.contains(local):
            return period.end
    later_today = [p.end for p in periods_on(local.date(), weekly, special) if p.end > local]
    if later_today:
        return max(later_today)
    return datetime.combine(local.date() + timedelta(days=1), time(0), tzinfo=STORE_TIMEZONE)


def _period(day: date, opens: time, closes: time) -> Period:
    start = datetime.combine(day, opens, tzinfo=STORE_TIMEZONE)
    end_day = day if closes > opens else day + timedelta(days=1)
    return Period(start, datetime.combine(end_day, closes, tzinfo=STORE_TIMEZONE))
