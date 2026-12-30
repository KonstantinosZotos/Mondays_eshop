"""
Writing to the points ledger. Every change goes through _record(), which
locks the account row, adds a PointsTransaction and updates the cached
balance in one transaction.

The orders module calls points_redeem() while placing an order; earning and
giving back happen when the order's status changes (receivers.py).
"""

import calendar
from datetime import datetime
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.catalog.models import Product

from .models import LoyaltyAccount, PointsProgram, PointsTransaction
from .rules import EarnItem, ItemRule, points_to_earn

Kind = PointsTransaction.Kind


class PointsError(Exception):
    """The points can't be used (e.g. the balance changed meanwhile)."""


def program_active() -> PointsProgram | None:
    return PointsProgram.objects.filter(is_active=True).first()


def account_for(user: User) -> LoyaltyAccount:
    """The customer's account, created on first use."""
    account, _created = LoyaltyAccount.objects.get_or_create(user=user)
    return account


def item_rules(program: PointsProgram) -> list[ItemRule]:
    """The program's per-item rules, as numbers for rules.points_to_earn."""
    return [
        ItemRule(
            points=rule.points_per_item,
            product_ids={product.pk for product in rule.products.all()},
            category_ids={category.pk for category in rule.categories.all()},
        )
        for rule in program.item_rules.prefetch_related("products", "categories")
    ]


def earn_items(lines: list[tuple[int, int]]) -> list[EarnItem]:
    """(product id, quantity) pairs with each product's category, in one query."""
    categories = dict(
        Product.objects.filter(pk__in=[pid for pid, _qty in lines]).values_list("pk", "category_id")
    )
    return [EarnItem(pid, categories.get(pid, 0), qty) for pid, qty in lines]


def order_points(program: PointsProgram, order) -> int:
    """The points a completed order earns (without the welcome bonus)."""
    lines = list(order.items.values_list("product_id", "quantity"))
    return points_to_earn(program, items_amount_of(order), earn_items(lines), item_rules(program))


def items_amount_of(order) -> Decimal:
    """What the customer paid for the items: subtotal minus item discounts (not delivery)."""
    item_discounts = order.discounts.filter(applies_to_delivery=False).aggregate(
        total=Sum("amount")
    )["total"]
    return order.subtotal - (item_discounts or 0)


# --- Orders ----------------------------------------------------------------------------


def points_redeem(*, user: User, order, points: int) -> None:
    """Take points for an order being placed. Call inside the order's transaction."""
    account = LoyaltyAccount.objects.select_for_update().get(pk=account_for(user).pk)
    if account.points_balance < points:
        raise PointsError(_("Your points balance has changed. Please check your order."))
    _record(account, Kind.REDEEM, -points, order=order)


def points_earn_for_order(*, order, now: datetime | None = None) -> int:
    """
    A completed order earns points (plus the welcome bonus on a customer's
    first one). Guests and orders without an active program earn nothing.
    Safe to call twice: an order earns once. Returns the points added.
    """
    program = program_active()
    if program is None or order.user_id is None:
        return 0
    now = now or timezone.now()
    earned = order_points(program, order)
    try:
        with transaction.atomic():
            account = LoyaltyAccount.objects.select_for_update().get(pk=account_for(order.user).pk)
            first_order = not account.transactions.filter(
                kind__in=[Kind.EARN, Kind.WELCOME]
            ).exists()
            if earned:
                _record(account, Kind.EARN, earned, order=order)
            if first_order and program.welcome_bonus_points:
                _record(account, Kind.WELCOME, program.welcome_bonus_points, order=order)
                earned += program.welcome_bonus_points
            account.last_activity_at = now
            account.save(update_fields=["last_activity_at", "updated_at"])
    except IntegrityError:
        return 0  # already earned (the signal ran twice)
    return earned


def points_reverse_for_order(*, order) -> int:
    """The order failed: give back the points it used. Returns the points given back."""
    used = PointsTransaction.objects.filter(order=order, kind=Kind.REDEEM).first()
    if used is None:
        return 0
    try:
        with transaction.atomic():
            account = LoyaltyAccount.objects.select_for_update().get(pk=used.account_id)
            _record(account, Kind.REVERSE, -used.points, order=order)
    except IntegrityError:
        return 0  # already given back
    return -used.points


def points_take_back_for_order(*, order) -> int:
    """
    A completed order was cancelled (an HQ test order): take back the points it
    earned (with a welcome bonus), as a correction, never below 0.
    """
    earned = PointsTransaction.objects.filter(order=order, kind__in=[Kind.EARN, Kind.WELCOME])
    if not earned:
        return 0
    with transaction.atomic():
        account = LoyaltyAccount.objects.select_for_update().get(pk=earned[0].account_id)
        if account.transactions.filter(order=order, kind=Kind.ADJUST).exists():
            return 0  # already taken back
        points = min(sum(row.points for row in earned), account.points_balance)
        if points <= 0:
            return 0
        _record(
            account, Kind.ADJUST, -points, order=order, note=_("Test order: points taken back.")
        )
    return points


# --- HQ and the daily job ------------------------------------------------------------------


def points_adjust(
    *, account: LoyaltyAccount, points: int, note: str, by: User
) -> PointsTransaction:
    """A correction made in admin (e.g. +50 as an apology), recorded with who and why."""
    with transaction.atomic():
        account = LoyaltyAccount.objects.select_for_update().get(pk=account.pk)
        return _record(account, Kind.ADJUST, points, note=note, created_by=by)


def points_expire_inactive(*, now: datetime | None = None) -> int:
    """
    Expire the balance of customers with no completed order for the program's
    expire_after_inactive_months. Run daily (manage.py expire_points). Returns
    how many accounts expired.
    """
    program = program_active()
    if program is None or not program.expire_after_inactive_months:
        return 0
    now = now or timezone.now()
    cutoff = add_months(now, -program.expire_after_inactive_months)
    expired = 0
    for account_id in LoyaltyAccount.objects.filter(
        points_balance__gt=0, last_activity_at__lt=cutoff
    ).values_list("id", flat=True):
        with transaction.atomic():
            account = LoyaltyAccount.objects.select_for_update().get(pk=account_id)
            if account.points_balance > 0:
                _record(account, Kind.EXPIRE, -account.points_balance)
                expired += 1
    return expired


def expires_on(account: LoyaltyAccount, program: PointsProgram) -> datetime | None:
    """When the balance expires if the customer doesn't order (None = never)."""
    months = program.expire_after_inactive_months
    if not months or not account.last_activity_at or account.points_balance <= 0:
        return None
    return add_months(account.last_activity_at, months)


def add_months(moment: datetime, months: int) -> datetime:
    """The same day `months` later (or earlier); the 31st becomes the month's last day."""
    month_index = moment.month - 1 + months
    year, month = moment.year + month_index // 12, month_index % 12 + 1
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


# --- The single place where balances change -------------------------------------------------


def _record(account: LoyaltyAccount, kind: str, points: int, **fields) -> PointsTransaction:
    """Add a ledger row and update the cached balance. The account must be locked."""
    row = PointsTransaction.objects.create(account=account, kind=kind, points=points, **fields)
    account.points_balance += points
    account.save(update_fields=["points_balance", "updated_at"])
    return row
