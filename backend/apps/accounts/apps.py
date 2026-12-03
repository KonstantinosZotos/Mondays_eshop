from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class AccountsConfig(AppConfig):
    """Users, saved addresses, and login (through django-allauth)."""

    name = "apps.accounts"
    label = "accounts"
    verbose_name = _("Users")  # "Accounts" is already used by allauth in admin

    def ready(self) -> None:
        # Register the API docs extension (importing the module is enough).
        from . import schema  # noqa: F401
