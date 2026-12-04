"""The points maths: pure functions of the program's settings."""

from decimal import Decimal as D

import pytest

from apps.loyalty.models import PointsProgram
from apps.loyalty.rules import (
    EarnItem,
    ItemRule,
    points_to_earn,
    points_to_next_reward,
    redeem_from_amount,
    redeemable,
    usable_value,
)

SEVENTY = {
    "reward_points": 70,
    "reward_value": D("2.00"),
    "min_points_to_redeem": 70,
    "max_redeem_percent": 100,
}


def program(**fields) -> PointsProgram:
    return PointsProgram(**fields)  # not saved: the rules need only the numbers


@pytest.mark.parametrize(
    ("fields", "amount", "points"),
    [
        ({}, D("12.80"), 12),  # 1 per €1, rounded down
        ({"points_per_euro": D("2")}, D("12.80"), 25),
        ({"points_per_euro": D("0"), "points_per_order": 10}, D("12.80"), 10),  # per order only
        ({"points_per_order": 5}, D("12.80"), 17),  # both
        ({}, D("0.00"), 0),
    ],
)
def test_points_to_earn(fields, amount, points):
    assert points_to_earn(program(**fields), amount) == points


@pytest.mark.parametrize(
    ("fields", "balance", "amount", "expected"),
    [
        # Defaults: 100 points = €5.00, in full steps, minimum 100, up to 50%
        ({}, 240, D("30.00"), (200, D("10.00"))),  # 2 steps; 40 points stay
        ({}, 240, D("10.00"), (100, D("5.00"))),  # 50% of 10.00 = 5.00 = 1 step
        ({}, 99, D("30.00"), (0, D("0.00"))),  # not a full step yet
        ({}, 240, D("8.00"), (0, D("0.00"))),  # 50% = 4.00, less than a step
        ({"redeem_in_steps": False}, 240, D("30.00"), (240, D("12.00"))),  # any number
        # "70 points = €2.00" (the example), up to 100% of the order
        (SEVENTY, 100, D("20.00"), (70, D("2.00"))),
        (SEVENTY, 150, D("20.00"), (140, D("4.00"))),
        ({**SEVENTY, "redeem_in_steps": False}, 100, D("20.00"), (100, D("2.85"))),
    ],
)
def test_redeemable(fields, balance, amount, expected):
    usable = redeemable(program(**fields), balance, amount)
    assert (usable.points, usable.amount) == expected


def test_redeem_from_amount():
    assert redeem_from_amount(program()) == D("10.00")  # €5.00 step at 50%
    assert redeem_from_amount(program(max_redeem_percent=100)) == D("5.00")
    assert redeem_from_amount(program(**SEVENTY)) == D("2.00")


def test_add_months():
    from datetime import datetime

    from apps.loyalty.services import add_months

    assert add_months(datetime(2026, 12, 4), 12) == datetime(2027, 12, 4)
    assert add_months(datetime(2026, 1, 31), 1) == datetime(2026, 2, 28)
    assert add_months(datetime(2026, 3, 15), -12) == datetime(2025, 3, 15)


FREDDO, BROWNIE, COFFEE, SWEETS = 1, 2, 10, 20
ITEMS = [EarnItem(FREDDO, COFFEE, quantity=3), EarnItem(BROWNIE, SWEETS, quantity=1)]


@pytest.mark.parametrize(
    ("rules", "points"),
    [
        ([ItemRule(10, category_ids={COFFEE})], 12 + 30),  # 10 per coffee, on top of per euro
        ([ItemRule(10, category_ids={COFFEE}), ItemRule(5, product_ids={BROWNIE})], 12 + 35),
        # A coffee matching two rules gets the highest, not both
        ([ItemRule(10, category_ids={COFFEE}), ItemRule(15, product_ids={FREDDO})], 12 + 45),
        ([ItemRule(10, product_ids={99})], 12),
    ],
)
def test_points_per_item(rules, points):
    assert points_to_earn(program(), D("12.80"), ITEMS, rules) == points


def test_points_per_item_only():
    scheme = program(points_per_euro=D("0"))
    assert points_to_earn(scheme, D("12.80"), ITEMS, [ItemRule(10, category_ids={COFFEE})]) == 30


@pytest.mark.parametrize("fields", [{"reward_value": D("0")}, {"max_redeem_percent": 0}])
def test_zero_means_points_are_only_collected(fields):
    scheme = program(**fields)
    assert redeemable(scheme, 500, D("50.00")).points == 0
    assert redeem_from_amount(scheme) is None
    assert points_to_earn(scheme, D("12.80")) == 12  # still earned


@pytest.mark.parametrize(
    ("fields", "balance", "value", "to_next"),
    [
        (SEVENTY, 40, D("0.00"), 30),  # the screenshot: not a full step yet
        (SEVENTY, 70, D("2.00"), 70),
        (SEVENTY, 150, D("4.00"), 60),
        ({**SEVENTY, "redeem_in_steps": False}, 40, D("0.00"), None),  # below the minimum 70
        ({**SEVENTY, "redeem_in_steps": False, "min_points_to_redeem": 1}, 40, D("1.14"), None),
        ({**SEVENTY, "reward_value": D("0")}, 500, D("0.00"), None),  # collect only
    ],
)
def test_usable_value_and_next_reward(fields, balance, value, to_next):
    scheme = program(**fields)
    assert usable_value(scheme, balance) == value
    assert points_to_next_reward(scheme, balance) == to_next
