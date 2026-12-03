"""
Top-level URL routes.

- /admin/         Django admin (HQ manages products, stores, ... here at first)
- /api/health/    is the API up and can it reach the database?
- /api/schema/    machine-readable OpenAPI description of the API
- /api/docs/      interactive API documentation (Swagger UI)
- /api/v1/...     feature endpoints, versioned so the mobile app can't break
                  when the API changes later
"""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

api_v1_patterns: list = [
    # Each module adds its routes here, e.g.
    # path("catalog/", include("apps.catalog.urls")),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/v1/", include(api_v1_patterns)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="api-docs"),
]
