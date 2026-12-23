"""
The filters at the top of every report: a period (in Athens time), a store,
delivery or pickup, website or app.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from django import forms
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.catalog.cart import Fulfilment
from apps.orders.models import Channel
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import Store

PERIODS = [
    ("today", _("Today")),
    ("yesterday", _("Yesterday")),
    ("week", _("This week")),
    ("month", _("This month")),
    ("last_month", _("Last month")),
    ("custom", _("Dates")),
]


class FilterForm(forms.Form):
    period = forms.ChoiceField(label=_("Period"), choices=PERIODS, required=False)
    date_from = forms.DateField(
        label=_("From"), required=False, widget=forms.DateInput(attrs={"type": "date"})
    )
    date_to = forms.DateField(
        label=_("To"), required=False, widget=forms.DateInput(attrs={"type": "date"})
    )
    store = forms.ModelChoiceField(
        label=_("Store"), queryset=Store.objects.all(), required=False, empty_label=_("All stores")
    )
    fulfilment = forms.ChoiceField(
        label=_("Fulfilment"), choices=[("", _("All")), *Fulfilment.choices], required=False
    )
    channel = forms.ChoiceField(
        label=_("Channel"), choices=[("", _("All")), *Channel.choices], required=False
    )


@dataclass(frozen=True)
class Filters:
    first_day: date
    last_day: date  # included
    store: Store | None = None
    fulfilment: str = ""
    channel: str = ""

    @property
    def start(self) -> datetime:
        return datetime.combine(self.first_day, time.min, tzinfo=STORE_TIMEZONE)

    @property
    def end(self) -> datetime:
        """The moment after the last day (not included)."""
        return datetime.combine(self.last_day + timedelta(days=1), time.min, tzinfo=STORE_TIMEZONE)

    def days(self) -> list[date]:
        return [
            self.first_day + timedelta(days=n)
            for n in range((self.last_day - self.first_day).days + 1)
        ]


def period_days(period: str, today: date) -> tuple[date, date]:
    if period == "today":
        return today, today
    if period == "yesterday":
        return today - timedelta(days=1), today - timedelta(days=1)
    if period == "week":  # Monday to today
        return today - timedelta(days=today.weekday()), today
    if period == "last_month":
        last = today.replace(day=1) - timedelta(days=1)
        return last.replace(day=1), last
    return today.replace(day=1), today  # this month (the default)


def filters_from(form: FilterForm, today: date | None = None) -> Filters:
    """The filters the form asks for; anything missing or wrong falls back to this month."""
    today = today or timezone.localdate(timezone=STORE_TIMEZONE)
    data = form.cleaned_data if form.is_valid() else {}
    period = data.get("period") or "month"
    first, last = period_days(period, today)
    if period == "custom":
        first = data.get("date_from") or first
        last = data.get("date_to") or last
        if first > last:
            first, last = last, first
    return Filters(
        first_day=first,
        last_day=last,
        store=data.get("store"),
        fulfilment=data.get("fulfilment") or "",
        channel=data.get("channel") or "",
    )
