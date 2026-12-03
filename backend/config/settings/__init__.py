"""
Settings are split by environment:

- base.py  shared by every environment
- dev.py   local development (DEBUG on)
- test.py  automated tests (fast, isolated)
- prod.py  production (secure defaults)

Choose one with the DJANGO_SETTINGS_MODULE environment variable,
e.g. DJANGO_SETTINGS_MODULE=config.settings.prod
"""
