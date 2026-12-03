from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class AccountsConfig(AppConfig):
    """Users, roles and login. Filled out in step 3."""

    name = "apps.accounts"
    label = "accounts"
    verbose_name = _("Accounts")
