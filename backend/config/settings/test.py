"""Settings for automated tests (pytest)."""

from .base import *  # noqa: F403

DEBUG = False

# Hashing passwords securely is slow on purpose. Tests create many users,
# so use a fast (insecure) hasher here only.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
