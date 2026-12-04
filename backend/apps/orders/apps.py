from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class OrdersConfig(AppConfig):
    """Checkout, orders and their history."""

    name = "apps.orders"
    label = "orders"
    verbose_name = _("Orders")
