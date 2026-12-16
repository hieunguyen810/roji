"""Generate the real-OSM Tokyo basemap used by the /explore minimap.

One-time bake: fetch central-Tokyo geography from OpenStreetMap (Overpass),
project it with scripts/tokyo_geo.py, simplify it, and write a self-contained,
styled SVG to apps/web/public/maps/tokyo-base.svg.  The browser never fetches
OSM data at runtime, so the map stays offline and cheap to render.

Run:

    python3 scripts/generate_tokyo_basemap.py

Re-running uses the cached Overpass responses in data/explore/osm-cache/ unless
--refresh is passed.  OSM data is © OpenStreetMap contributors, ODbL.
"""

from __future__ import annotations

import argparse
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Iterable

from tokyo_geo import (
    LAT_MAX,
    LAT_MIN,
    LON_MAX,
    LON_MIN,
    MAP_H,
    MAP_W,
    MAP_Y,
    OVERPASS_BBOX,
    load_places,
    project,
)

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "apps/web/public/maps"
OUT_FILE = OUT_DIR / "tokyo-base.svg"
CACHE_DIR = ROOT / "data/explore/osm-cache"
OVERPASS_URLS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

QUERIES = {
    "roads": (
        f'[out:json][timeout:180];way["highway"~'
        f'"^(motorway|trunk|primary|secondary|tertiary|residential|living_street|unclassified)$"]'
        f'({OVERPASS_BBOX});out geom;'
    ),
    "rail": (
        f'[out:json][timeout:180];way["railway"~'
        f'"^(rail|tram|subway|light_rail)$"]({OVERPASS_BBOX});out geom;'
    ),
    "water": (
        f'[out:json][timeout:180];('
        f'way["waterway"="river"]({OVERPASS_BBOX});'
        f'way["natural"="water"]({OVERPASS_BBOX});'
        f'relation["natural"="water"]({OVERPASS_BBOX});'
        f');out geom;'
    ),
    "parks": (
        f'[out:json][timeout:180];('
        f'way["leisure"~"^(park|garden)$"]({OVERPASS_BBOX});'
        f'relation["leisure"~"^(park|garden)$"]({OVERPASS_BBOX});'
        f');out geom;'
    ),
}

# road class -> (casing colour, casing width, fill colour, fill width, priority,
#                simplification epsilon, max paths, min path length)
ROAD_STYLES = {
    "motorway": ("#e6b45f", 1.7, "#fcd34d", 1.15, 0, 0.12, 60, 0.2),
    "trunk": ("#e6b45f", 1.6, "#fcd34d", 1.05, 0, 0.12, 80, 0.2),
    "primary": ("#e7d5ad", 1.35, "#fde68a", 0.9, 1, 0.22, 220, 0.4),
    "secondary": ("#ddd8ce", 1.05, "#fffdf8", 0.7, 2, 0.25, 200, 0.4),
    "tertiary": ("#dedad2", 0.8, "#fffdf8", 0.5, 3, 0.32, 400, 0.6),
    "residential": (None, 0, "#ffffff", 0.34, 4, 0.38, 1000, 0.8),
    "living_street": (None, 0, "#ffffff", 0.3, 4, 0.38, 60, 0.8),
    "unclassified": (None, 0, "#ffffff", 0.3, 4, 0.38, 400, 0.8),
}


def fetch(name: str, query: str, refresh: bool) -> dict:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{name}.json"
    if path.exists() and not refresh:
        return json.loads(path.read_text(encoding="utf-8"))

    payload = urllib.parse.urlencode({"data": query}).encode("utf-8")
    last_error: Exception | None = None
    for attempt in range(12):
        url = OVERPASS_URLS[attempt % len(OVERPASS_URLS)]
        try:
            request = urllib.request.Request(
                url,
                data=payload,
                headers={"User-Agent": "roji-basemap/1.0 (personal study app)"},
            )
            with urllib.request.urlopen(request, timeout=240) as response:
                raw = response.read()
            result = json.loads(raw)
            if "elements" not in result:
                raise ValueError(f"unexpected Overpass response for {name}")
            path.write_bytes(raw)
            print(f"  fetched {name}: {len(result['elements'])} elements, {len(raw) // 1024} KB")
            return result
        except Exception as exc:  # network / Overpass capacity / partial reads
            last_error = exc
            wait = min(30, 2 * (2**min(attempt, 4)))
            print(f"  {name}: retry in {wait}s via {url.split('/')[2]} ({exc})")
            time.sleep(wait)
    raise RuntimeError(f"failed to fetch {name} from Overpass: {last_error}")


def geometries(element: dict) -> Iterable[list[dict]]:
    """Yield projected point rings/lines for a way or relation element."""
    if element.get("type") == "relation":
        for member in element.get("members", []):
            if member.get("type") == "way" and member.get("geometry"):
                if member.get("role") in ("outer", "", None):
                    yield member["geometry"]
    elif element.get("geometry"):
        yield element["geometry"]


def project_geometry(geometry: list[dict]) -> list[tuple[float, float]]:
    return [project(point["lon"], point["lat"]) for point in geometry]


def simplify(points: list[tuple[float, float]], epsilon: float) -> list[tuple[float, float]]:
    """Ramer-Douglas-Peucker in projected map units."""
    if len(points) <= 2:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        if last - first < 2:
            continue
        ax, ay = points[first]
        bx, by = points[last]
        dx, dy = bx - ax, by - ay
        length2 = dx * dx + dy * dy
        farthest, farthest_index = -1.0, -1
        for i in range(first + 1, last):
            px, py = points[i]
            if length2 == 0:
                distance = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length2))
                distance = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if distance > farthest:
                farthest, farthest_index = distance, i
        if farthest > epsilon:
            keep[farthest_index] = True
            stack.append((first, farthest_index))
            stack.append((farthest_index, last))
    return [p for p, k in zip(points, keep) if k]


def fmt(points: list[tuple[float, float]]) -> str:
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in points)


def path_length(points: list[tuple[float, float]]) -> float:
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def centroid(points: list[tuple[float, float]]) -> tuple[float, float]:
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return sum(xs) / len(xs), sum(ys) / len(ys)


def in_bounds(point: tuple[float, float]) -> bool:
    x, y = point
    return 0 <= x <= MAP_W and MAP_Y <= y <= MAP_Y + MAP_H


def polygon_area(points: list[tuple[float, float]]) -> float:
    return 0.5 * abs(
        sum(
            points[i][0] * points[(i + 1) % len(points)][1]
            - points[(i + 1) % len(points)][0] * points[i][1]
            for i in range(len(points))
        )
    )


def element_name(element: dict) -> str:
    tags = element.get("tags", {})
    return tags.get("name:ja") or tags.get("name") or ""


def build_svg(data: dict[str, dict]) -> str:
    lines: list[str] = []
    add = lines.append
    add(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {MAP_Y:.2f} {MAP_W} {MAP_H:.2f}" '
        f'width="100" height="{MAP_H:.2f}" role="img" '
        f'aria-label="Map of central Tokyo with real roads, railways, parks and the Sumida River">'
    )
    add('  <style>')
    add('    .lbl { font-family: sans-serif; paint-order: stroke; stroke: #fffdf8; stroke-width: 0.45; stroke-linejoin: round; }')
    add('  </style>')
    add(f'  <rect x="0" y="{MAP_Y:.2f}" width="{MAP_W}" height="{MAP_H:.2f}" fill="#f8f7f4"/>')

    # Water bodies first, then the river on top.
    add('  <g id="water">')
    water_lines: list[list[tuple[float, float]]] = []
    water_polygons: list[list[tuple[float, float]]] = []
    for element in data["water"]["elements"]:
        tags = element.get("tags", {})
        is_river = tags.get("waterway") == "river"
        for geometry in geometries(element):
            points = simplify(project_geometry(geometry), 0.25)
            if len(points) < 2:
                continue
            closed = points[0] == points[-1]
            if is_river and not closed and path_length(points) >= 0.5:
                water_lines.append(points)
            elif closed and len(points) >= 4 and polygon_area(points) >= 0.05:
                water_polygons.append(points)
    water_polygons = sorted(water_polygons, key=polygon_area, reverse=True)[:30]
    water_lines = sorted(water_lines, key=path_length, reverse=True)[:30]
    for polygon in water_polygons:
        add(f'    <polygon points="{fmt(polygon)}" fill="#a9d2ef" stroke="#8fc4e8" stroke-width="0.12"/>')
    for line in water_lines:
        add(f'    <polyline points="{fmt(line)}" fill="none" stroke="#a9d2ef" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>')
        add(f'    <polyline points="{fmt(line)}" fill="none" stroke="#c4e2f6" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>')
    add('  </g>')

    # Parks and gardens (large ones only; small gardens are visual noise here).
    add('  <g id="parks">')
    park_polygons: list[list[tuple[float, float]]] = []
    for element in data["parks"]["elements"]:
        for geometry in geometries(element):
            points = simplify(project_geometry(geometry), 0.25)
            if len(points) >= 4 and points[0] == points[-1] and polygon_area(points) >= 0.05:
                park_polygons.append(points)
    for polygon in sorted(park_polygons, key=polygon_area, reverse=True)[:120]:
        add(f'    <polygon points="{fmt(polygon)}" fill="#c8e6c0" stroke="#b4d9aa" stroke-width="0.12"/>')
    add('  </g>')

    # Roads: minor first so major roads sit on top.  Each class is simplified
    # and capped so the whole basemap stays a small, cheap-to-render asset.
    roads: dict[str, list[list[tuple[float, float]]]] = {key: [] for key in ROAD_STYLES}
    for element in data["roads"]["elements"]:
        road_class = element.get("tags", {}).get("highway")
        if road_class not in roads:
            continue
        _, _, _, _, _, epsilon, _, min_length = ROAD_STYLES[road_class]
        points = simplify(project_geometry(element["geometry"]), epsilon)
        if len(points) >= 2 and path_length(points) >= min_length:
            roads[road_class].append(points)
    for road_class, style in ROAD_STYLES.items():
        roads[road_class] = sorted(roads[road_class], key=path_length, reverse=True)[: style[6]]

    def draw_roads(paths: list[list[tuple[float, float]]], casing: str | None, cw: float, fill: str, fw: float) -> None:
        if casing:
            for path in paths:
                add(f'    <polyline points="{fmt(path)}" fill="none" stroke="{casing}" stroke-width="{cw}" stroke-linecap="round" stroke-linejoin="round"/>')
        for path in paths:
            add(f'    <polyline points="{fmt(path)}" fill="none" stroke="{fill}" stroke-width="{fw}" stroke-linecap="round" stroke-linejoin="round"/>')

    for road_class in sorted(ROAD_STYLES, key=lambda key: ROAD_STYLES[key][4]):
        casing, cw, fill, fw = ROAD_STYLES[road_class][:4]
        if roads[road_class]:
            add(f'  <g id="road-{road_class}">')
            draw_roads(roads[road_class], casing, cw, fill, fw)
            add('  </g>')

    # Railways: longest lines first, capped.
    add('  <g id="rail">')
    rail_lines = []
    for element in data["rail"]["elements"]:
        points = simplify(project_geometry(element["geometry"]), 0.3)
        if len(points) >= 2 and path_length(points) >= 0.4:
            rail_lines.append(points)
    for points in sorted(rail_lines, key=path_length, reverse=True)[:250]:
        add(f'    <polyline points="{fmt(points)}" fill="none" stroke="#a8a29e" stroke-width="0.35" stroke-dasharray="1.4 0.7" opacity="0.85"/>')
    add('  </g>')

    # Ward names at reviewed ward-centre coordinates (OSM relation bbox
    # queries return unrelated wards, so these are curated instead).
    add('  <g id="ward-labels">')
    for district in load_places().get("districts", {}).values():
        x, y = project(district["lon"], district["lat"])
        if not in_bounds((x, y)):
            continue
        add(f'    <text class="lbl" x="{x:.2f}" y="{y:.2f}" text-anchor="middle" font-size="2.1" fill="#94a3b8">{_escape(district["nameJa"])}</text>')
    add('  </g>')

    # A few major street names, aligned with their longest segment.
    add('  <g id="street-labels">')
    placed = 0
    for road_class in ("motorway", "trunk", "primary"):
        for element in data["roads"]["elements"]:
            if placed >= 10:
                break
            name = element_name(element)
            if not name:
                continue
            if element.get("tags", {}).get("highway") != road_class:
                continue
            points = simplify(project_geometry(element["geometry"]), 0.15)
            if len(points) < 2:
                continue
            longest = max(zip(points, points[1:]), key=lambda pair: math.dist(*pair))
            (x1, y1), (x2, y2) = longest
            if not in_bounds(((x1 + x2) / 2, (y1 + y2) / 2)):
                continue
            angle = math.degrees(math.atan2(y2 - y1, x2 - x1))
            if angle > 90 or angle < -90:
                angle += 180
            add(
                f'    <text class="lbl" x="{(x1 + x2) / 2:.2f}" y="{(y1 + y2) / 2:.2f}" '
                f'text-anchor="middle" font-size="1.35" fill="#a1a1aa" '
                f'transform="rotate({angle:.1f} {(x1 + x2) / 2:.2f} {(y1 + y2) / 2:.2f})">'
                f'{_escape(name)}</text>'
            )
            placed += 1
    add('  </g>')

    add(
        f'  <text class="lbl" x="1" y="{MAP_Y + MAP_H - 0.6:.2f}" font-size="1.25" '
        f'fill="#64748b">© OpenStreetMap contributors</text>'
    )
    add('</svg>')
    return "\n".join(lines) + "\n"


def _escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="re-fetch OSM data instead of using the cache")
    args = parser.parse_args()

    print(f"Fetching OSM geometry for bbox {LON_MIN},{LAT_MIN} .. {LON_MAX},{LAT_MAX}")
    data = {name: fetch(name, query, args.refresh) for name, query in QUERIES.items()}
    svg = build_svg(data)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(svg, encoding="utf-8")
    print(f"Wrote {OUT_FILE.relative_to(ROOT)} ({len(svg) // 1024} KB)")


if __name__ == "__main__":
    main()
