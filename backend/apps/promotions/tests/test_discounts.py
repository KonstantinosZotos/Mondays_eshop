"""The discount maths: a pure function, no database."""

from decimal import Decimal as D

import pytest

from apps.promotions.discounts import CartItem, CouponRules, discount_amount

FREDDO, BROWNIE, CAPPUCCINO = 1, 2, 3
COFFEE, SWEETS = 10, 20

CART = [
    CartItem(FREDDO, COFFEE, unit_price=D("3.40"), quantity=2),  # 6.80
    CartItem(FREDDO, COFFEE, unit_price=D("3.00"), quantity=1),  # the cheaper Freddo
    CartItem(BROWNIE, SWEETS, unit_price=D("2.80"), quantity=1),
]  # 12.60 in total
FEE = D("1.50")


@pytest.mark.parametrize(
    ("rules", "expected"),
    [
        (CouponRules("percentage", D("10")), D("1.26")),  # 10% of 12.60
        (CouponRules("percentage", D("15")), D("1.89")),  # 1.89, rounded half up
        (CouponRules("percentage", D("50"), max_discount=D("5.00")), D("5.00")),  # capped
        (CouponRules("percentage", D("10"), category_ids={COFFEE}), D("0.98")),  # 9.80 coffee
        (CouponRules("percentage", D("10"), product_ids={BROWNIE}), D("0.28")),
        (CouponRules("fixed_amount", D("2.00")), D("2.00")),
        (CouponRules("fixed_amount", D("5.00"), product_ids={BROWNIE}), D("2.80")),  # not more
        (CouponRules("free_delivery", D("0")), FEE),
        (CouponRules("free_product", D("0"), product_ids={FREDDO}), D("3.00")),  # cheaper one
        (CouponRules("free_product", D("0"), product_ids={CAPPUCCINO, BROWNIE}), D("2.80")),
        (CouponRules("free_product", D("0"), category_ids={COFFEE}), D("3.00")),  # any coffee
        (
            CouponRules("free_product", D("0"), category_ids={COFFEE}, max_discount=D("2.50")),
            D("2.50"),
        ),
        (CouponRules("free_product", D("0"), product_ids={CAPPUCCINO}), D("0.00")),  # not in cart
        (CouponRules("percentage", D("10"), product_ids={CAPPUCCINO}), D("0.00")),
    ],
)
def test_discount_amount(rules, expected):
    assert discount_amount(rules, CART, FEE) == expected
