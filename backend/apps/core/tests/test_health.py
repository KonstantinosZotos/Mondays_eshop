from unittest.mock import patch

import pytest
from django.db import DatabaseError
from django.urls import reverse
from rest_framework.test import APIClient


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.mark.django_db
def test_health_returns_ok_when_database_is_reachable(api_client):
    response = api_client.get(reverse("health"))

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


@pytest.mark.django_db
def test_health_returns_503_when_database_is_down(api_client):
    with patch("apps.core.views.connection.cursor", side_effect=DatabaseError):
        response = api_client.get(reverse("health"))

    assert response.status_code == 503
    assert response.json() == {"status": "error", "database": "error"}
