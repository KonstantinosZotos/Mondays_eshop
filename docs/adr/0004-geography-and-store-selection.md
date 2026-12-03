# 0004. Geography and store selection

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Customers must be matched to a store: for delivery, the store whose delivery
area contains their address; for pickup, the stores closest to them. HQ must
be able to draw delivery areas on a map or import them from other tools
(e.g. Google My Maps). Stores also need opening hours, including split shifts,
hours past midnight and holidays.

## Decision

**Geographic data in PostGIS:**

- Store locations are `Point`s and delivery zones are `MultiPolygon`s, in GPS
  coordinates (WGS84, SRID 4326), the same system browsers, phones and Google
  Places use, so no conversion is needed at the edges.
- "Which zone contains this address?" is one database query (`ST_Contains`).
  If zones of several stores contain the address, **the closest store wins**
  (sorted by distance in the same query).
- Distances are geodetic (measured on the Earth's surface, in metres).
- Circular zones are drawn in the **Greek grid** (EPSG:2100, measured in metres)
  and converted back to GPS degrees. Drawn directly in degrees, a circle of
  0.036° (4 km north-south) would reach only about 3.2 km east-west in Athens,
  because one degree of longitude there is about 88 km, not 111 km.

**Zone editing:** Django admin's built-in map (OpenStreetMap) for drawing, plus
an import page for GeoJSON, KML and KMZ files. Heights in KML coordinates are
dropped; points and lines in the file are ignored.

**Opening hours** are plain Python functions (`apps/stores/hours.py`) that
receive the hours and a moment, in Athens time:

- several periods per day (split shifts)
- closing before opening = ends the next day (18:00-02:00)
- special dates replace the weekly hours (holidays)
- no separate "last order" setting: HQ sets the online hours slightly before
  the real closing time

A store's status is `open`, `paused` (open, but staff switched online orders
off) or `closed` (with the next opening time).

## Alternatives considered

- **Radius per store instead of polygons.** Simpler, but real delivery areas
  follow roads and neighbourhoods, not circles.
- **Checking zones in Python** (load every zone, test each). Works for 3 stores,
  but slows down as stores and zone detail grow; PostGIS uses a spatial index.
- **The `geography` column type** instead of `geometry`. Slightly simpler
  distance maths, but fewer supported operations; Django already measures
  geodetic distances on `geometry` columns in GPS coordinates.

## Consequences

- The backend needs the GDAL/GEOS/PROJ libraries (installed in the Docker image
  and in CI).
- Store lists load hours in a fixed number of queries (prefetching), however
  many stores there are; a test enforces this.
- The initial 4 km circles are temporary; real zones will be drawn or imported.
