from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class XqposConfig(AppConfig):
    """
    Sends accepted orders to the store's xqpos POS (the EDS API), so staff
    don't type online orders into the register by hand. See ADR 0022.
    """

    name = "apps.xqpos"
    label = "xqpos"
    verbose_name = _("xqpos POS")

    def ready(self) -> None:
        from . import receivers  # noqa: F401  (connects the signal receivers)
