from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class LoyaltyConfig(AppConfig):
    """Points: customers earn them on completed orders and pay with them at checkout."""

    name = "apps.loyalty"
    label = "loyalty"
    verbose_name = _("Loyalty")

    def ready(self) -> None:
        from . import receivers  # noqa: F401  (earn on completion, give back on failure)
