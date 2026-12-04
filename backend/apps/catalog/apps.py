from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class CatalogConfig(AppConfig):
    """Products, categories, price lists (catalogues) and product options (modifiers)."""

    name = "apps.catalog"
    label = "catalog"
    verbose_name = _("Catalog")
