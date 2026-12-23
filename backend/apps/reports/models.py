"""
No tables of its own: the reports read the orders. This model only gives the
admin a "Reports" entry and the permission to see it ("Can view reports"),
which can be given to staff users who aren't superusers.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _


class Report(models.Model):
    class Meta:
        managed = False  # no database table
        default_permissions = ()
        permissions = [("view_reports", _("Can view reports"))]
        verbose_name = _("report")
        verbose_name_plural = _("reports")

    def __str__(self) -> str:
        return str(self._meta.verbose_name)
