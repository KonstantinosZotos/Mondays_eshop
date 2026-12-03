from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class StoresConfig(AppConfig):
    """Stores, opening hours, delivery zones and store staff."""

    name = "apps.stores"
    label = "stores"
    verbose_name = _("Stores")
