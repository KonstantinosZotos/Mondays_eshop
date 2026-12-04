from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class PortalConfig(AppConfig):
    """
    The store portal's API: the screens store staff use (orders board, stock,
    pausing). It owns no tables; it combines the orders, catalog and stores
    modules, and checks that the user may manage the store.
    """

    name = "apps.portal"
    label = "portal"
    verbose_name = _("Store portal")
