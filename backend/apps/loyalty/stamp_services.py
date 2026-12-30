"""
Writing to stamp cards. Like points (services.py), every change goes through
_record(): lock the card, add a StampTransaction, update the cached balance.

Rewards are used when an order is placed (stamps_redeem, called by orders);
stamps are earned when it is completed and rewards given back when it fails
(receivers.py).
"""

from datetime import datetime

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User

from .models import StampCard, StampCardProgram, StampTransaction
from .services import add_months
from .stamp_rules import CardRules, Unit, stamps_to_earn

Kind = StampTransaction.Kind


class StampsError(Exception):
    """The reward can't be used (e.g. the card changed meanwhile)."""


def active_programs(now: datetime | None = None) -> list[StampCardProgram]:
    """Cards running now, with their products and categories loaded."""
    now = now or timezone.now()
    return list(
        StampCardProgram.objects.filter(is_active=True)
        .filter(Q(valid_from__isnull=True) | Q(valid_from__lte=now))
        .filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
        .prefetch_related(
            "earn_products", "earn_categories", "reward_products", "reward_categories"
        )
    )


def card_rules(program: StampCardProgram) -> CardRules:
    return CardRules(
        program_id=program.pk,
        stamps_required=program.stamps_required,
        stamps_per_item=program.stamps_per_item,
        earn_product_ids={p.pk for p in program.earn_products.all()},
        earn_category_ids={c.pk for c in program.earn_categories.all()},
        reward_product_ids={p.pk for p in program.reward_products.all()},
        reward_category_ids={c.pk for c in program.reward_categories.all()},
        reward_max_value=program.reward_max_value,
    )


def balances(user: User, programs: list[StampCardProgram]) -> dict[int, int]:
    """The customer's stamps per program (0 without a card yet), in one query."""
    found = dict(
        StampCard.objects.filter(user=user, program__in=programs).values_list(
            "program_id", "stamps_balance"
        )
    )
    return {program.pk: found.get(program.pk, 0) for program in programs}


def card_for(user: User, program: StampCardProgram) -> StampCard:
    card, _created = StampCard.objects.get_or_create(user=user, program=program)
    return card


# --- Orders ----------------------------------------------------------------------------


def stamps_redeem(*, user: User, program: StampCardProgram, order) -> None:
    """Use a full card's reward for an order being placed (inside its transaction)."""
    card = StampCard.objects.select_for_update().get(pk=card_for(user, program).pk)
    if card.stamps_balance < program.stamps_required:
        raise StampsError(_("Your stamp card has changed. Please check your order."))
    _record(card, Kind.REDEEM, -program.stamps_required, order=order)


def stamps_earn_for_order(*, order, now: datetime | None = None) -> int:
    """
    A completed order earns stamps on every running card, for each paid unit
    that qualifies. Units made free (free-product coupon, card reward) earn
    nothing. Safe to call twice. Returns the stamps added.
    """
    if order.user_id is None:
        return 0
    programs = active_programs(now)
    if not programs:
        return 0
    paid = _paid_units(order)
    total = 0
    for program in programs:
        earned = stamps_to_earn(card_rules(program), paid)
        if not earned:
            continue
        try:
            with transaction.atomic():
                card = StampCard.objects.select_for_update().get(
                    pk=card_for(order.user, program).pk
                )
                _record(card, Kind.EARN, earned, order=order)
                card.last_activity_at = now or timezone.now()
                card.save(update_fields=["last_activity_at", "updated_at"])
        except IntegrityError:
            continue  # already earned for this order
        total += earned
    return total


def stamps_reverse_for_order(*, order) -> int:
    """The order failed: give back the rewards it used."""
    given_back = 0
    for used in StampTransaction.objects.filter(order=order, kind=Kind.REDEEM):
        try:
            with transaction.atomic():
                card = StampCard.objects.select_for_update().get(pk=used.card_id)
                _record(card, Kind.REVERSE, -used.stamps, order=order)
        except IntegrityError:
            continue
        given_back -= used.stamps
    return given_back


def stamps_take_back_for_order(*, order) -> int:
    """
    A completed order was cancelled (an HQ test order): take back the stamps it
    earned, as a correction, as far as the card still has them (never below 0).
    """
    taken = 0
    for earned in StampTransaction.objects.filter(order=order, kind=Kind.EARN):
        with transaction.atomic():
            card = StampCard.objects.select_for_update().get(pk=earned.card_id)
            if card.transactions.filter(order=order, kind=Kind.ADJUST).exists():
                continue  # already taken back
            stamps = min(earned.stamps, card.stamps_balance)
            if stamps > 0:
                _record(
                    card,
                    Kind.ADJUST,
                    -stamps,
                    order=order,
                    note=_("Test order: stamps taken back."),
                )
                taken += stamps
    return taken


# --- HQ and the daily job ------------------------------------------------------------------


def stamps_adjust(*, card: StampCard, stamps: int, note: str, by: User) -> StampTransaction:
    with transaction.atomic():
        card = StampCard.objects.select_for_update().get(pk=card.pk)
        return _record(card, Kind.ADJUST, stamps, note=note, created_by=by)


def stamps_expire_inactive(*, now: datetime | None = None) -> int:
    """Expire the stamps of cards with no stamp for their program's months. Run daily."""
    now = now or timezone.now()
    expired = 0
    for program in StampCardProgram.objects.filter(expire_after_inactive_months__isnull=False):
        cutoff = add_months(now, -program.expire_after_inactive_months)
        for card_id in program.cards.filter(
            stamps_balance__gt=0, last_activity_at__lt=cutoff
        ).values_list("id", flat=True):
            with transaction.atomic():
                card = StampCard.objects.select_for_update().get(pk=card_id)
                if card.stamps_balance > 0:
                    _record(card, Kind.EXPIRE, -card.stamps_balance)
                    expired += 1
    return expired


def expires_on(card_stamps: int, last_activity_at, program: StampCardProgram):
    months = program.expire_after_inactive_months
    if not months or not last_activity_at or card_stamps <= 0:
        return None
    return add_months(last_activity_at, months)


# --- Helpers -------------------------------------------------------------------------------


def _paid_units(order) -> list[Unit]:
    """
    The order's single units without those made free: each discount with a
    product (free-product coupon, card reward) took the cheapest unit of it.
    """
    lines = order.items.values_list("product_id", "product__category_id", "unit_price", "quantity")
    units = [
        Unit(product_id, category_id, price)
        for product_id, category_id, price, quantity in lines
        for _ in range(quantity)
    ]
    for product_id in order.discounts.filter(product__isnull=False).values_list(
        "product_id", flat=True
    ):
        free = min(
            (u for u in units if u.product_id == product_id), key=lambda u: u.price, default=None
        )
        if free:
            units.remove(free)
    return units


def _record(card: StampCard, kind: str, stamps: int, **fields) -> StampTransaction:
    row = StampTransaction.objects.create(card=card, kind=kind, stamps=stamps, **fields)
    card.stamps_balance += stamps
    card.save(update_fields=["stamps_balance", "updated_at"])
    return row
