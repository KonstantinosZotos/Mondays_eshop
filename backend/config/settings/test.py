"""Settings for automated tests (pytest)."""

from .base import *  # noqa: F403

DEBUG = False

# Hashing passwords securely is slow on purpose. Tests create many users,
# so use a fast (insecure) hasher here only.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Tests don't run a worker: tasks are recorded instead of run, so tests can
# check what was scheduled and run the task functions directly.
TASKS = {"default": {"BACKEND": "django.tasks.backends.dummy.DummyBackend"}}

# Rate limit counters in memory: fast, and emptied before each test (conftest.py).
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

# Never ask Cloudflare from tests; the tests that check the bot check set a key.
TURNSTILE_SECRET_KEY = ""
