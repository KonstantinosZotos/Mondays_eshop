"""
How much a coupon takes off a cart: a pure function (no queries), so every
rule is easy to test. services.coupon_apply checks first whether the
customer may use the coupon at all.
"""

from collections.abc import Collection, Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from .models import DiscountType

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


@dataclass(frozen=True)
class CartItem:
    """One cart line as priced by the server (catalog.cart.quote_cart)."""

    product_id: int
    category_id: int
    unit_price: Decimal  # with options
    quantity: int

    @property
    def total(self) -> Decimal:
        return self.unit_price * self.quantity


@dataclass(frozen=True)
class CouponRules:
    """The parts of a coupon that decide the amount."""

    discount_type: str
    value: Decimal
    max_discount: Decimal | None = None
    product_ids: Collection[int] = ()  # empty with category_ids empty = whole cart
    category_ids: Collection[int] = ()


def discount_amount(
    rules: CouponRules, items: Sequence[CartItem], delivery_fee: Decimal
) -> Decimal:
    """The discount in euros (0 if nothing in the cart qualifies)."""
    match rules.discount_type:
        case DiscountType.FREE_DELIVERY:
            return delivery_fee
        case DiscountType.FREE_PRODUCT:
            unit = free_unit(rules, items)
            return _capped(rules, unit.unit_price) if unit else ZERO
        case DiscountType.PERCENTAGE:
            total = sum((item.total for item in items if _matches(rules, item)), ZERO)
            return _capped(
                rules, (total * rules.value / 100).quantize(CENT, rounding=ROUND_HALF_UP)
            )
        case DiscountType.FIXED_AMOUNT:
            total = sum((item.total for item in items if _matches(rules, item)), ZERO)
            return min(rules.value, total)
    raise ValueError(f"Unknown discount type: {rules.discount_type}")


def free_unit(rules: CouponRules, items: Sequence[CartItem]) -> CartItem | None:
    """For free-product coupons: the cheapest matching item ("any coffee"), options included."""
    return min(
        (item for item in items if _matches(rules, item)), key=lambda i: i.unit_price, default=None
    )


def _matches(rules: CouponRules, item: CartItem) -> bool:
    """Is the item one the coupon applies to? No products or categories = every item."""
    if not rules.product_ids and not rules.category_ids:
        return True
    return item.product_id in rules.product_ids or item.category_id in rules.category_ids


def _capped(rules: CouponRules, amount: Decimal) -> Decimal:
    return min(amount, rules.max_discount) if rules.max_discount is not None else amount
