from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.utils.translation import gettext_lazy as _

from .models import Address, User


class AddressInline(admin.StackedInline):
    """Show a user's saved addresses on their page in admin."""

    model = Address
    extra = 0
    fields = [
        ("label", "is_default"),
        ("street", "street_number", "floor"),
        ("city", "postal_code"),
        "doorbell_name",
        "notes",
        "location",
    ]


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    """Django's user admin, adjusted for email login (no username field)."""

    inlines = [AddressInline]
    ordering = ["-date_joined"]
    list_display = ["email", "first_name", "last_name", "phone", "is_staff", "date_joined"]
    list_filter = ["is_staff", "is_active", "marketing_opt_in", "preferred_language"]
    search_fields = ["email", "first_name__unaccent", "last_name__unaccent", "phone"]

    fieldsets = [
        (None, {"fields": ["email", "password"]}),
        (
            _("Personal info"),
            {"fields": ["first_name", "last_name", "phone", "preferred_language"]},
        ),
        (_("Consent"), {"fields": ["marketing_opt_in"]}),
        (
            _("Permissions"),
            {"fields": ["is_active", "is_staff", "is_superuser", "groups", "user_permissions"]},
        ),
        (_("Important dates"), {"fields": ["last_login", "date_joined"]}),
    ]
    add_fieldsets = [
        (None, {"classes": ["wide"], "fields": ["email", "password1", "password2"]}),
    ]
