"""The points maths: pure functions of the program's settings (no queries)."""

from collections.abc import Collection, Sequence
from dataclasses import dataclass
from decimal import ROUND_DOWN, Decimal

from .models import PointsProgram

CENT = Decimal("0.01")


@dataclass(frozen=True)
class Redeemable:
    points: int  # how many points can be used on this order (0 = none)
    amount: Decimal  # what they are worth


@dataclass(frozen=True)
class EarnItem:
    """One order line, for per-item rules."""

    product_id: int
    category_id: int
    quantity: int


@dataclass(frozen=True)
class ItemRule:
    """A per-item rule's numbers: `points` for each unit of these products or categories."""

    points: int
    product_ids: Collection[int] = ()
    category_ids: Collection[int] = ()

    def matches(self, item: EarnItem) -> bool:
        return item.product_id in self.product_ids or item.category_id in self.category_ids


def points_to_earn(
    program: PointsProgram,
    items_amount: Decimal,
    items: Sequence[EarnItem] = (),
    item_rules: Sequence[ItemRule] = (),
) -> int:
    """
    Points for an order whose items cost `items_amount` after discounts: per
    euro, plus per order, plus per item. An item matching several per-item
    rules gets the highest, so one coffee never counts twice.
    """
    per_euro = (max(items_amount, Decimal("0")) * program.points_per_euro).to_integral_value(
        rounding=ROUND_DOWN
    )
    per_item = sum(
        max((rule.points for rule in item_rules if rule.matches(item)), default=0) * item.quantity
        for item in items
    )
    return int(per_euro) + program.points_per_order + per_item


def points_value(program: PointsProgram, points: int) -> Decimal:
    """What `points` are worth: 70 points at "70 = €2.00" are €2.00."""
    return (program.reward_value * points / program.reward_points).quantize(
        CENT, rounding=ROUND_DOWN
    )


def usable_value(program: PointsProgram, balance: int) -> Decimal:
    """
    What the balance is worth when spent: in full steps only whole steps count
    (40 points at "70 = €2.00" are worth €0 until they reach 70). €0 while
    points are only collected.
    """
    if not program.can_redeem or balance < program.effective_min_points:
        return Decimal("0.00")
    if program.redeem_in_steps:
        balance -= balance % program.reward_points
    return points_value(program, balance)


def points_to_next_reward(program: PointsProgram, balance: int) -> int | None:
    """How many more points until the next reward ("30 more for €2.00"); None if not in steps."""
    if not program.can_redeem or not program.redeem_in_steps:
        return None
    if balance < program.effective_min_points:
        return program.effective_min_points - balance
    return program.reward_points - balance % program.reward_points


def redeem_from_amount(program: PointsProgram) -> Decimal | None:
    """
    The smallest items total points can be used on: the minimum must fit within
    max_redeem_percent. "100 points = €5.00", minimum 100, at 50% = €10.00.
    None when points can't be used at all.
    """
    if not program.can_redeem:
        return None
    value = points_value(program, program.effective_min_points)
    return (value * 100 / program.max_redeem_percent).quantize(CENT)


def redeemable(program: PointsProgram, balance: int, items_amount: Decimal) -> Redeemable:
    """
    The most points the customer can use on items costing `items_amount`: no
    more than their balance, no more than max_redeem_percent of the items, in
    full steps if the program says so, and nothing below the minimum.
    """
    if not program.can_redeem or items_amount <= 0:
        return Redeemable(0, Decimal("0.00"))
    max_amount = items_amount * program.max_redeem_percent / 100
    max_points = int(
        (max_amount * program.reward_points / program.reward_value).to_integral_value(
            rounding=ROUND_DOWN
        )
    )
    points = min(balance, max_points)
    if program.redeem_in_steps:
        points -= points % program.reward_points
    if points < program.effective_min_points:
        return Redeemable(0, Decimal("0.00"))
    return Redeemable(points, points_value(program, points))
