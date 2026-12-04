# Backend image: Python 3.13 + our dependencies, installed with uv.
# Hardened for production in the deployment step (non-root user, no dev tools).
FROM python:3.13-slim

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

# Install dependencies first, in their own layer: Docker reuses this layer
# on rebuilds unless pyproject.toml or uv.lock change, so builds stay fast.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project

# Then copy the code.
COPY . .

EXPOSE 8000
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000"]
