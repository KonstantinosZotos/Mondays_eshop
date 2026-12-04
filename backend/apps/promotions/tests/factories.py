"""Coupons for tests."""

from decimal import Decimal

from apps.promotions.models import Coupon


def make_coupon(code: str = "SUMMER10", **fields) -> Coupon:
    defaults = {
        "title_el": "10% έκπτωση",
        "title_en": "10% off",
        "discount_type": "percentage",
        "value": Decimal("10"),
        "allow_guests": True,
    }
    return Coupon.objects.create(code=code, **{**defaults, **fields})
