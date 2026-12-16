"""Shared geographic projection for Roji's real-OSM Tokyo basemap.

The minimap's inline SVG uses viewBox="-5 -5 110 110".  The basemap image and
all interactive pins must agree on coordinates, so both the SVG generator and
the JSON generator import this module.

Ground distances are preserved: longitude is scaled by cos(latitude) and the
map is centred vertically inside the square viewBox.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLACES_FILE = ROOT / "data" / "explore" / "osm-places.json"

# Central Tokyo, covering every explorable scene and landmark (incl. Odaiba
# and Futako-Tamagawa).
LON_MIN, LON_MAX = 139.62, 139.815
LAT_MIN, LAT_MAX = 35.60, 35.73

LAT0 = (LAT_MIN + LAT_MAX) / 2
COS_LAT = math.cos(math.radians(LAT0))
GROUND_X = (LON_MAX - LON_MIN) * COS_LAT
GROUND_Y = LAT_MAX - LAT_MIN
SCALE = 100.0 / max(GROUND_X, GROUND_Y)

MAP_W = 100.0
MAP_H = GROUND_Y * SCALE
MAP_Y = (100.0 - MAP_H) / 2.0  # basemap image's y offset in the parent viewBox

# Overpass bounding-box order is (lat_min, lon_min, lat_max, lon_max).
OVERPASS_BBOX = f"{LAT_MIN},{LON_MIN},{LAT_MAX},{LON_MAX}"


def project(lon: float, lat: float) -> tuple[float, float]:
    """Project lon/lat into the minimap viewBox coordinate space."""
    x = (lon - LON_MIN) * COS_LAT * SCALE
    y = (LAT_MAX - lat) * SCALE + MAP_Y
    return round(x, 3), round(y, 3)


def load_places() -> dict:
    return json.loads(PLACES_FILE.read_text(encoding="utf-8"))


def place_xy(kind: str, key: str) -> tuple[float, float] | None:
    entry = load_places().get(kind, {}).get(key)
    if not entry:
        return None
    return project(entry["lon"], entry["lat"])
