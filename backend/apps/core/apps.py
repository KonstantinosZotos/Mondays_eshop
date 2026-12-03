from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Shared building blocks used by every other module."""

    name = "apps.core"
    label = "core"
