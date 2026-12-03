"""
Shared test fixtures, available to every test in the project.

A fixture is a ready-made object a test receives just by naming it as an
argument, e.g. `def test_something(auth_client): ...`.
"""

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.models import User


@pytest.fixture(autouse=True)
def _clear_cache():
    """
    Start every test with an empty cache. allauth counts login and signup
    attempts in the cache (rate limiting), so counts must not leak between tests.
    "autouse" means every test gets this without asking for it.
    """
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client() -> APIClient:
    """A client that is not logged in."""
    return APIClient()


@pytest.fixture
def user(db) -> User:
    return User.objects.create_user(
        email="maria@example.com",
        password="Coffee-lover-2026",
        first_name="Maria",
        last_name="Papadopoulou",
        phone="+306912345678",
    )


@pytest.fixture
def other_user(db) -> User:
    return User.objects.create_user(email="nikos@example.com", password="Espresso-fan-2026")


@pytest.fixture
def auth_client(user) -> APIClient:
    """A client logged in as `user` (skips the real login flow)."""
    client = APIClient()
    client.force_authenticate(user=user)
    return client
