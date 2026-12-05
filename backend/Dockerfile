# Backend image: Python 3.13 + our dependencies, installed with uv.
#
# Two versions ("targets") from one file:
# - dev:  with the test tools (pytest, ruff); docker-compose.yml on your Mac uses it
# - prod: without them, running as a normal user instead of root; deploy/ uses it
FROM python:3.13-slim AS base

# uv is a fast Python package manager; copy its binary from the official image.
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /uvx /bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/opt/venv/bin:$PATH"

# - gdal-bin: GDAL, GEOS and PROJ, map libraries Django needs for PostGIS features
# - gettext: tools for the Greek/English translation files (makemessages, compilemessages)
RUN apt-get update \
    && apt-get install -y --no-install-recommends gdal-bin gettext \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY pyproject.toml uv.lock ./


# --- development ------------------------------------------------------------------------
FROM base AS dev
# Dependencies first, in their own layer: Docker reuses it on rebuilds unless
# pyproject.toml or uv.lock change, so builds stay fast.
RUN uv sync --frozen --no-install-project
COPY . .
EXPOSE 8000
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]


# --- production -------------------------------------------------------------------------
FROM base AS prod
RUN uv sync --frozen --no-install-project --no-dev
COPY . .
# A normal user: if the app were ever broken into, the attacker isn't root.
# The folders for uploads and collected static files belong to it, so the
# Docker volumes mounted there start out writable.
RUN useradd --uid 1000 --create-home app \
    && mkdir -p /app/media /app/staticfiles \
    && chown -R app:app /app/media /app/staticfiles
USER app
EXPOSE 8000
# gthread workers keep long uploads (gallery videos) from being cut off.
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", \
     "--workers", "2", "--threads", "4", "--worker-class", "gthread", \
     "--timeout", "120", "--access-logfile", "-"]
