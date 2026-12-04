"""The stamp card maths: pure functions, no database."""

from decimal import Decimal as D

from apps.loyalty.stamp_rules import (
    CardRules,
    reward_amount,
    reward_unit,
    stamps_to_earn,
    units_of,
    without,
)

FREDDO, CAPPUCCINO, BROWNIE = 1, 2, 3
COFFEE, SWEETS = 10, 20

COFFEE_CARD = CardRules(
    program_id=1,
    stamps_required=9,
    stamps_per_item=1,
    earn_product_ids=set(),
    earn_category_ids={COFFEE},
    reward_product_ids=set(),
    reward_category_ids={COFFEE},
)
CART = units_of(
    [
        (FREDDO, COFFEE, D("3.40"), 2, "Freddo"),
        (CAPPUCCINO, COFFEE, D("3.00"), 1, "Cappuccino"),
        (BROWNIE, SWEETS, D("2.80"), 1, "Brownie"),
    ]
)


def test_each_unit_is_separate():
    assert len(CART) == 4


def test_only_qualifying_units_earn():
    assert stamps_to_earn(COFFEE_CARD, CART) == 3


def test_stamps_per_item():
    double = CardRules(**{**COFFEE_CARD.__dict__, "stamps_per_item": 2})
    assert stamps_to_earn(double, CART) == 6


def test_the_reward_is_the_cheapest_qualifying_unit():
    unit = reward_unit(COFFEE_CARD, CART)
    assert (unit.name, unit.price) == ("Cappuccino", D("3.00"))  # not the cheaper brownie


def test_the_free_unit_earns_no_stamp():
    paid = without(CART, reward_unit(COFFEE_CARD, CART))
    assert stamps_to_earn(COFFEE_CARD, paid) == 2


def test_reward_cap():
    capped = CardRules(**{**COFFEE_CARD.__dict__, "reward_max_value": D("2.50")})
    assert reward_amount(capped, reward_unit(capped, CART)) == D("2.50")


def test_no_reward_item_in_the_cart():
    assert reward_unit(COFFEE_CARD, units_of([(BROWNIE, SWEETS, D("2.80"), 1, "")])) is None
