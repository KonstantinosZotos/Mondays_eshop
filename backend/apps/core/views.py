from django.db import DatabaseError, connection
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

# Possible values of each field in the health response.
HEALTH_STATES = ["ok", "error"]


class HealthCheckView(APIView):
    """
    Reports whether the API is running and can reach the database.

    Used by the frontend during development, and later by the hosting
    platform to know when the app is ready to receive traffic.
    """

    permission_classes = [AllowAny]  # public: no login needed
    authentication_classes: list = []  # skip auth/CSRF checks entirely

    @extend_schema(
        responses=inline_serializer(
            name="HealthCheck",
            fields={
                "status": serializers.ChoiceField(choices=HEALTH_STATES),
                "database": serializers.ChoiceField(choices=HEALTH_STATES),
            },
        ),
    )
    def get(self, request: Request) -> Response:
        database_ok = _database_is_reachable()
        return Response(
            {
                "status": "ok" if database_ok else "error",
                "database": "ok" if database_ok else "error",
            },
            status=status.HTTP_200_OK if database_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        )


def _database_is_reachable() -> bool:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return True
    except DatabaseError:
        return False
