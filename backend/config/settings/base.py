"""
Settings shared by every environment.

Anything secret or environment-specific (passwords, hosts, debug flag) is read
from environment variables, never written in code. In development those
variables come from the .env file at the repository root.
"""

from decimal import Decimal
from pathlib import Path

import environ

# backend/ folder
BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()
# Read the .env file at the repository root if it exists (local development).
# In Docker and production the variables are provided by the environment instead.
environ.Env.read_env(BASE_DIR.parent / ".env")

# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------

SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = env.bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])

# ---------------------------------------------------------------------------
# Applications
# ---------------------------------------------------------------------------

DJANGO_APPS = [
    # Must come before django.contrib.admin so admin shows el/en fields.
    "modeltranslation",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.gis",  # PostGIS: map points and delivery zones
    "django.contrib.postgres",  # unaccent: admin search ignores Greek accents
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "drf_spectacular",
    "phonenumber_field",
    "allauth",
    "allauth.account",
    "allauth.headless",
    "adminsortable2",  # drag-and-drop ordering in admin
    "django_tasks_db",  # stores background tasks in PostgreSQL (see TASKS)
]

# Our own modules. Each business area is one Django app inside apps/.
LOCAL_APPS = [
    "apps.core",
    "apps.accounts",
    "apps.stores",
    "apps.catalog",
    "apps.orders",
    "apps.promotions",
    "apps.loyalty",
    "apps.notifications",
    "apps.portal",
    "apps.xqpos",
    "apps.places",
    "apps.website",
    "apps.reports",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",  # picks Greek/English per request
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        # Project-level templates, checked before the apps' own: used to
        # override third-party templates (e.g. allauth's emails in templates/account/).
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

# One URL holds all connection details, e.g.
# postgres://user:password@host:5432/dbname
DATABASES = {"default": env.db("DATABASE_URL")}
# Use the PostGIS flavour of the PostgreSQL backend (adds geographic queries).
DATABASES["default"]["ENGINE"] = "django.contrib.gis.db.backends.postgis"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------

# Our own user model (apps/accounts/models.py). Must be set before the first
# migration: Django cannot easily switch user models later.
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",  # Django admin login
    "allauth.account.auth_backends.AuthenticationBackend",  # customer login
]

# --- django-allauth: sign up, login, email verification, password reset ---
# Docs: https://docs.allauth.org/en/latest/headless/
ACCOUNT_USER_MODEL_USERNAME_FIELD = None  # our User has no username
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*"]  # "*" means required
# Extra signup fields (name, phone, language, newsletter consent)
ACCOUNT_SIGNUP_FORM_CLASS = "apps.accounts.forms.SignupForm"
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_EMAIL_VERIFICATION = "mandatory"  # must verify email before logging in
# Users type a short code from the email instead of clicking a link:
# works the same in the browser and in the mobile app.
ACCOUNT_EMAIL_VERIFICATION_BY_CODE_ENABLED = True
ACCOUNT_PASSWORD_RESET_BY_CODE_ENABLED = True
ACCOUNT_EMAIL_SUBJECT_PREFIX = "Monday's · "

HEADLESS_ONLY = True  # API only: allauth renders no HTML pages of its own
HEADLESS_SERVE_SPECIFICATION = True  # auth API docs at /_allauth/openapi.html
# Show those docs with Swagger UI (has "Try it out") instead of Redoc (read-only).
HEADLESS_SPECIFICATION_TEMPLATE_NAME = "accounts/auth_api_docs.html"

# Where the ordering app lives, used to build links inside emails.
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
HEADLESS_FRONTEND_URLS = {
    "account_signup": f"{FRONTEND_URL}/account/signup",
    "account_confirm_email": f"{FRONTEND_URL}/account/verify-email/{{key}}",
    "account_reset_password": f"{FRONTEND_URL}/account/password/reset",
    "account_reset_password_from_key": f"{FRONTEND_URL}/account/password/reset/{{key}}",
}

# Phone numbers typed without a country code are treated as Greek.
PHONENUMBER_DEFAULT_REGION = "GR"

# ---------------------------------------------------------------------------
# Languages and time
# ---------------------------------------------------------------------------

LANGUAGE_CODE = "el"
LANGUAGES = [
    ("el", "Ελληνικά"),
    ("en", "English"),
]
LOCALE_PATHS = [BASE_DIR / "locale"]
USE_I18N = True

# Translated database fields (django-modeltranslation): a field "name" gets
# columns name_el and name_en. Greek is required; English falls back to Greek.
MODELTRANSLATION_DEFAULT_LANGUAGE = "el"
MODELTRANSLATION_FALLBACK_LANGUAGES = ("el",)

TIME_ZONE = "Europe/Athens"
USE_TZ = True  # store all times in UTC, show them in Athens time

# ---------------------------------------------------------------------------
# Static and uploaded files
# ---------------------------------------------------------------------------

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------

# One URL describes the email server, e.g. smtp+tls://user:password@host:587
# Development uses Mailpit, a fake inbox at http://localhost:8025.
# The fallback prints emails to the console.
_email = env.email_url("EMAIL_URL", default="consolemail://")
# The mailbox login can also be given on its own (EMAIL_HOST_USER and
# EMAIL_HOST_PASSWORD), so an address like no-reply@… needs no %-encoding.
_email_options = {
    "host": _email.get("EMAIL_HOST"),
    "port": _email.get("EMAIL_PORT"),
    "username": env("EMAIL_HOST_USER", default=_email.get("EMAIL_HOST_USER")),
    "password": env("EMAIL_HOST_PASSWORD", default=_email.get("EMAIL_HOST_PASSWORD")),
    "use_tls": _email.get("EMAIL_USE_TLS"),
    "use_ssl": _email.get("EMAIL_USE_SSL"),
}
# Django 6.1 format for email servers ("mailers"). Empty options are left out,
# because backends such as the console one accept no server options.
MAILERS = {
    "default": {
        "BACKEND": _email["EMAIL_BACKEND"],
        "OPTIONS": {key: value for key, value in _email_options.items() if value},
    },
}
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="Mondays <no-reply@mondayscafe.gr>")
# Who receives the messages sent through the site's forms (comma-separated).
CONTACT_EMAILS = env.list("CONTACT_EMAILS", default=["info@mondayscafe.gr"])
FRANCHISE_EMAILS = env.list("FRANCHISE_EMAILS", default=CONTACT_EMAILS)

# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------

# Minutes a store has to accept a new order before it is cancelled automatically.
ORDER_ACCEPT_MINUTES = 10
# Orders staff never mark as completed are completed this long after their promised time.
ORDER_AUTO_COMPLETE_MINUTES = 60

# Περιβαλλοντικός φόρος, per unit, on products marked "environmental tax" (the
# old site's "foros"). Our prices include it; xqpos adds it by itself, so it is
# taken off the prices sent to xqpos (step 10).
ENVIRONMENTAL_TAX = Decimal("0.10")

# The xqpos POS (apps.xqpos): accepted orders of stores marked "send orders to
# xqpos" go to this API. Each store's keys are read from the environment:
# XQPOS_<NAME>_X4ID and XQPOS_<NAME>_APIKEY (see apps/xqpos/client.py).
XQPOS_URL = env("XQPOS_URL", default="https://api.xqpos.io/eds/06/")

# ---------------------------------------------------------------------------
# Background tasks (Django's Tasks framework)
# ---------------------------------------------------------------------------

# Work that shouldn't slow down a request, or must happen later: order emails,
# and cancelling orders a store didn't answer in time. Tasks are stored in
# PostgreSQL and run by a separate worker process:
#   python manage.py db_worker      (the "worker" service in docker-compose.yml)
TASKS = {
    "default": {
        "BACKEND": "django_tasks_db.DatabaseBackend",
        "QUEUES": ["default"],
    },
}

# ---------------------------------------------------------------------------
# Django REST Framework
# ---------------------------------------------------------------------------

REST_FRAMEWORK = {
    # Secure by default: every endpoint requires login unless it explicitly
    # opts out (e.g. the public menu or the health check).
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    # Listed first so that requests without login get "401 Unauthorized"
    # (log in, please) instead of "403 Forbidden" (not allowed).
    "DEFAULT_AUTHENTICATION_CLASSES": [
        # Mobile app: the "X-Session-Token" header returned at login
        "apps.accounts.authentication.SessionTokenAuthentication",
        # Web: the login cookie set by allauth (with CSRF protection)
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Limits for endpoints anyone can use, per visitor address (or account).
    # Only views that name a scope are limited: the site's forms ("inquiries")
    # and placing orders ("orders", counted only for orders actually placed).
    "DEFAULT_THROTTLE_RATES": {
        "inquiries": "10/hour",
        "orders": env("ORDER_RATE_LIMIT", default="5/hour"),  # the load test raises it
        "places": "300/hour",  # app address search, per customer: ~30 searches
    },
    # How many proxies (e.g. nginx) stand in front of Django. The visitor's
    # address is then read from the X-Forwarded-For header they add; with 0 it
    # is the connection's address. Wrong values let anyone fake their address.
    "NUM_PROXIES": env.int("NUM_PROXIES", default=0),
}

# The cache keeps the rate limits' counters (ours and allauth's login limits).
# In the database, so every Django process counts together: a per-process
# memory cache would let each gunicorn worker allow its own 5 orders an hour.
# The table is created by a migration (apps/core/migrations/0001).
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

# Cloudflare Turnstile, the invisible "are you human?" check at checkout
# (https://dash.cloudflare.com → Turnstile). The secret key stays on the
# server; empty = no check (development, tests).
TURNSTILE_SECRET_KEY = env("TURNSTILE_SECRET_KEY", default="")

# Google Places for the mobile app's address search (apps/places): a SERVER
# key, restricted to the server's IP address and to "Places API (New)". (The
# websites use their own browser key.) Empty = no address search in the app.
GOOGLE_PLACES_SERVER_KEY = env("GOOGLE_PLACES_SERVER_KEY", default="")

# Order notifications to the app go through Expo's push service. Only needed
# if "enhanced push security" is switched on at expo.dev (an access token).
EXPO_ACCESS_TOKEN = env("EXPO_ACCESS_TOKEN", default="")

# OpenAPI description of the API, shown at /api/docs/
SPECTACULAR_SETTINGS = {
    "TITLE": "Mondays API",
    "DESCRIPTION": "Backend API for the Mondays ordering platform.",
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    # Describe requests and responses separately, so fields that are always in
    # responses are marked required (the generated TypeScript types need no
    # "might be undefined" checks for them).
    "COMPONENT_SPLIT_REQUEST": True,
    # Give shared choice lists one clear name in the generated TypeScript types.
    "ENUM_NAME_OVERRIDES": {
        "HealthStateEnum": "apps.core.views.HEALTH_STATES",
        "StoreStatusEnum": "apps.stores.selectors.StoreState",
        "OrderStatusEnum": "apps.orders.models.OrderStatus",
        "PortalActionEnum": "apps.portal.serializers.ACTIONS",
    },
}

# ---------------------------------------------------------------------------
# Logging: everything goes to the console, where Docker collects it
# ---------------------------------------------------------------------------

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "{asctime} {levelname} {name}: {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": env("DJANGO_LOG_LEVEL", default="INFO")},
}
