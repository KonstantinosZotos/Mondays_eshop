from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class PromotionsConfig(AppConfig):
    """Coupons: codes customers type at checkout for a discount."""

    name = "apps.promotions"
    label = "promotions"
    verbose_name = _("Promotions")

    def ready(self) -> None:
        from . import receivers  # noqa: F401  (gives a coupon use back when an order fails)
