from django.db import models
from django.utils.translation import gettext_lazy as _


class TimeStampedModel(models.Model):
    """
    Base class that adds created/updated timestamps to any model.

    "abstract = True" means Django creates no table for this class itself;
    models that inherit from it get the two columns in their own table.
    """

    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    updated_at = models.DateTimeField(_("updated at"), auto_now=True)

    class Meta:
        abstract = True
