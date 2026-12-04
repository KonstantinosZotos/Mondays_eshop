"""
Top-level URL routes.

- /admin/         Django admin (HQ manages products, stores, ... here at first)
- /api/health/    is the API up and can it reach the database?
- /api/schema/    machine-readable OpenAPI description of the API
- /api/docs/      interactive API documentation (Swagger UI)
- /media/...      uploaded images (development only)
- /api/v1/...     feature endpoints, versioned so the mobile app can't break
                  when the API changes later
- /_allauth/...   signup, login, email verification, password reset (allauth)
                  /_allauth/browser/v1/...  for the websites (login cookie)
                  /_allauth/app/v1/...      for the mobile app (session token)
                  /_allauth/openapi.html    documentation of these endpoints
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

# Each module adds its routes here.
api_v1_patterns: list = [
    path("accounts/", include("apps.accounts.urls")),
    path("stores/", include("apps.stores.urls")),
    path("", include("apps.catalog.urls")),  # /api/v1/stores/<slug>/menu/
    path("orders/", include("apps.orders.urls")),
    path("portal/", include("apps.portal.urls")),  # store staff
    path("loyalty/", include("apps.loyalty.urls")),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/v1/", include(api_v1_patterns)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="api-docs"),
    path("_allauth/", include("allauth.headless.urls")),
]

if settings.DEBUG:
    # Serve uploaded images (product photos) in development. In production the
    # web server or a storage service serves them instead.
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
