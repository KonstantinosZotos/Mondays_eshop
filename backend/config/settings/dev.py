"""Local development settings."""

from .base import *  # noqa: F403
from .base import env

DEBUG = True

# Phones and tablets on the same Wi-Fi reach the dev servers by the Mac's
# address (http://192.168.x.x:5173). To allow them, set it in .env:
#   DEV_LAN_ADDRESS=192.168.0.172      (find it with: ipconfig getifaddr en0)
LAN_ADDRESS = env("DEV_LAN_ADDRESS", default="")

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "0.0.0.0", *([LAN_ADDRESS] if LAN_ADDRESS else [])]

# The apps' dev servers (Vite) forward /api and /_allauth to Django, so
# requests reach Django from a different origin. Trust them, or Django's CSRF
# protection refuses logins and other changes ("Origin checking failed").
DEV_PORTS = [5173, 5174, 5175]  # ordering app, portal, marketing site
CSRF_TRUSTED_ORIGINS = [f"http://localhost:{port}" for port in DEV_PORTS] + [
    f"http://{LAN_ADDRESS}:{port}" for port in DEV_PORTS if LAN_ADDRESS
]
