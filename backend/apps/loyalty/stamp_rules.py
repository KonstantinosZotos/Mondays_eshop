"""
The stamp card maths: pure functions (no queries), so every rule is easy to test.

A cart is handled as a list of single units ("3 × Freddo" = 3 units), so one
unit can be taken out once it has been made free (by a coupon or a card) and
can't be free twice or earn a stamp.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class Unit:
    """One item in the cart."""

    product_id: int
    category_id: int
    price: Decimal  # with options
    name: str = ""


@dataclass(frozen=True)
class CardRules:
    program_id: int
    stamps_required: int
    stamps_per_item: int
    earn_product_ids: Collection[int]
    earn_category_ids: Collection[int]
    reward_product_ids: Collection[int]
    reward_category_ids: Collection[int]
    reward_max_value: Decimal | None = None

    def earns(self, unit: Unit) -> bool:
        return (
            unit.product_id in self.earn_product_ids or unit.category_id in self.earn_category_ids
        )

    def can_be_reward(self, unit: Unit) -> bool:
        return (
            unit.product_id in self.reward_product_ids
            or unit.category_id in self.reward_category_ids
        )


def units_of(lines: Sequence[tuple[int, int, Decimal, int, str]]) -> list[Unit]:
    """(product id, category id, unit price, quantity, name) lines as single units."""
    return [
        Unit(product_id, category_id, price, name)
        for product_id, category_id, price, quantity, name in lines
        for _ in range(quantity)
    ]


def stamps_to_earn(rules: CardRules, paid_units: Sequence[Unit]) -> int:
    """Stamps for the paid units (free ones are already taken out)."""
    return sum(1 for unit in paid_units if rules.earns(unit)) * rules.stamps_per_item


def reward_unit(rules: CardRules, units: Sequence[Unit]) -> Unit | None:
    """The unit a full card makes free: the cheapest that can be the reward."""
    return min(
        (unit for unit in units if rules.can_be_reward(unit)),
        key=lambda unit: unit.price,
        default=None,
    )


def reward_amount(rules: CardRules, unit: Unit) -> Decimal:
    if rules.reward_max_value is not None:
        return min(unit.price, rules.reward_max_value)
    return unit.price


def without(units: Sequence[Unit], unit: Unit) -> list[Unit]:
    """The units with one copy of `unit` taken out."""
    remaining = list(units)
    remaining.remove(unit)
    return remaining
