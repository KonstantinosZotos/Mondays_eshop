"""Production settings: secure defaults. Real values come from environment variables."""

from .base import *  # noqa: F403
from .base import env

DEBUG = False

# Caddy (deploy/caddy) sits in front: it handles HTTPS and sends plain HTTP
# requests on, saying in X-Forwarded-Proto that the visitor used HTTPS.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Caddy already sends every http:// visit to https://. Django mustn't do it
# too: the site's build talks to Django directly (http://backend:8000).
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=False)
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])

# Tell browsers to only use HTTPS for these addresses (1 year). Only for the
# exact address: mondayscafe.gr has other subdomains (mail, the CRM) that this
# server doesn't control, and "preload" would be almost impossible to undo.
SECURE_HSTS_SECONDS = 60 * 60 * 24 * 365
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False

# Uploaded files are served by Caddy on the site's address. A full address, so
# links in the API are the same however Django was reached (the site's build
# asks Django directly, where the address would otherwise be backend:8000).
MEDIA_URL = env("DJANGO_MEDIA_URL", default="/media/")
