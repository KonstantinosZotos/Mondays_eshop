"""Local development settings."""

from .base import *  # noqa: F403

DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "0.0.0.0"]

# The ordering app's dev server (Vite) forwards /api and /_allauth to Django,
# so requests reach Django from a different origin. Trust it, or Django's CSRF
# protection refuses logins and other changes ("Origin checking failed").
CSRF_TRUSTED_ORIGINS = ["http://localhost:5173", "http://localhost:5174"]  # ordering app, portal
