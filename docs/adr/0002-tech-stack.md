# 0002. Technology stack

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

We need a backend API serving three web frontends (marketing site, ordering
app, store portal) and, later, iOS and Android apps. HQ needs a back office to
manage products and stores from day one, and delivery zones need geographic
queries ("which store delivers to this address?").

## Decision

| Area | Choice | Why |
|---|---|---|
| Backend | **Django 6.1 + Django REST Framework** | Mature, batteries included (ORM, migrations, auth, translations). Django admin gives HQ a back office for free. Upgrade to Django 6.2 LTS when released (April 2027). |
| API docs and contract | **drf-spectacular** (OpenAPI) | Interactive docs at `/api/docs/`, and a schema from which the TypeScript client is generated, so frontend and backend can't silently drift apart. |
| Database | **PostgreSQL 18 + PostGIS** | Reliable relational database; PostGIS adds map geometry for delivery zones and nearest-store queries. |
| Frontend | **React + TypeScript + Vite** | Industry standard; TypeScript catches errors before they reach users; Vite is fast. |
| Mobile (later) | **Expo (React Native)** | Shares language, types and API client with the web apps. |
| Python tooling | **uv**, **ruff**, **pytest** | Fast installs with a lockfile, one tool for linting and formatting, readable tests. |
| Frontend tooling | **pnpm workspaces**, **oxlint**, **Prettier** | Several apps and shared packages in one repository; fast linting; consistent formatting. |
| Local environment | **Docker Compose** | Same database and backend setup on every machine with one command. |
| CI | **GitHub Actions** | Lint, type-check and test every change automatically. |

Background jobs (Celery + Redis) and real-time updates (Django Channels) are
added in the steps that need them, not before.

## Alternatives considered

- **Next.js full-stack** (one TypeScript codebase). Less context switching, but
  no equivalent to Django admin, and Mondays' existing internal CRM is already
  built with Django.
- **FastAPI**. Fast and modern, but we would have to build the admin, auth and
  migrations that Django already provides.

## Consequences

- Two languages (Python and TypeScript); the generated API client bridges them.
- Local PostGIS image: the official `postgis/postgis` image has no Apple Silicon
  build, so local development and CI use `imresamu/postgis`, the multi-
  architecture build published by one of its maintainers. Production can use
  either.
