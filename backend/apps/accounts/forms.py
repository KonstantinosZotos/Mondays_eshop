from django import forms
from django.conf import settings
from django.utils.translation import gettext_lazy as _
from phonenumber_field.formfields import PhoneNumberField


class SignupForm(forms.Form):
    """
    Extra fields asked at signup, on top of allauth's email and password.

    allauth validates these together with its own fields (they arrive in the
    same JSON request) and then calls signup() once the user is created.
    """

    first_name = forms.CharField(label=_("first name"), max_length=150)
    last_name = forms.CharField(label=_("last name"), max_length=150)
    phone = PhoneNumberField(label=_("phone"))  # required: needed for delivery
    preferred_language = forms.ChoiceField(
        label=_("preferred language"), choices=settings.LANGUAGES, required=False
    )
    marketing_opt_in = forms.BooleanField(label=_("newsletter consent"), required=False)

    def signup(self, request, user) -> None:
        user.first_name = self.cleaned_data["first_name"]
        user.last_name = self.cleaned_data["last_name"]
        user.phone = self.cleaned_data["phone"]
        user.preferred_language = self.cleaned_data["preferred_language"] or "el"
        user.marketing_opt_in = self.cleaned_data["marketing_opt_in"]
        user.save()
