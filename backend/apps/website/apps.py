from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class WebsiteConfig(AppConfig):
    """Content of the marketing site (mondayscafe.gr) that HQ manages in admin: the gallery."""

    name = "apps.website"
    label = "website"
    verbose_name = _("Website")
