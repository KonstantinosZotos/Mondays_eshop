"""The discount maths: a pure function, no database."""

from decimal import Decimal as D

import pytest

from apps.promotions.discounts import CartItem, CouponRules, discount_amount, items_after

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


# --- The environmental tax is never discounted -------------------------------------------

TAXED_FREDDO = CartItem(FREDDO, COFFEE, unit_price=D("2.30"), quantity=1, fee=D("0.10"))


def test_percentage_leaves_out_the_environmental_tax():
    # 10% of 2.20, not of 2.30
    assert discount_amount(CouponRules("percentage", D("10")), [TAXED_FREDDO], FEE) == D("0.22")


def test_an_amount_off_never_takes_the_environmental_tax():
    assert discount_amount(CouponRules("fixed_amount", D("5.00")), [TAXED_FREDDO], FEE) == D("2.20")


def test_a_free_item_stays_fully_free():
    rules = CouponRules("free_product", D("0"), product_ids={FREDDO})
    assert discount_amount(rules, [TAXED_FREDDO], FEE) == D("2.30")


def test_items_after_a_discount_share_it_out_by_what_could_be_discounted():
    brownie = CartItem(BROWNIE, SWEETS, unit_price=D("2.80"), quantity=2)
    rules = CouponRules("percentage", D("10"))
    amount = discount_amount(rules, [TAXED_FREDDO, brownie], FEE)  # 0.22 + 0.56

    freddo_after, brownie_after = items_after(rules, [TAXED_FREDDO, brownie], amount)

    assert amount == D("0.78")
    assert freddo_after.unit_price.quantize(D("0.01")) == D("2.08")
    assert brownie_after.unit_price.quantize(D("0.01")) == D("2.52")
    assert freddo_after.fee == D("0.10")  # still inside the price
