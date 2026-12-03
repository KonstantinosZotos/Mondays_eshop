from django import forms
from django.utils.translation import gettext_lazy as _

from .models import Store
from .services import SUPPORTED_ZONE_FILES


class DeliveryZoneImportForm(forms.Form):
    """Admin form: upload a map file and create delivery zones from it."""

    store = forms.ModelChoiceField(label=_("store"), queryset=Store.objects.all())
    file = forms.FileField(
        label=_("map file"),
        help_text=_(
            "GeoJSON, KML or KMZ, e.g. exported from Google My Maps. "
            "Every polygon in the file becomes one zone."
        ),
        widget=forms.ClearableFileInput(attrs={"accept": ",".join(SUPPORTED_ZONE_FILES)}),
    )
    replace_existing = forms.BooleanField(
        label=_("replace the store's existing zones"), required=False
    )
