"""
Teaches drf-spectacular (the API docs generator) about allauth's mobile login
header, so the Swagger page at /api/docs/ shows an "Authorize" button where
you can paste a session token.
"""

from drf_spectacular.extensions import OpenApiAuthenticationExtension


class XSessionTokenScheme(OpenApiAuthenticationExtension):
    target_class = "apps.accounts.authentication.SessionTokenAuthentication"
    name = "sessionToken"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "header", "name": "X-Session-Token"}
