"""Sync Places hotspot geometry from the scene SVG to the scene JSON.

The SVG is the single source of truth: every clickable object is a group with
`id="<object-id>" data-bbox="x,y,w,h"`. This script copies those values into
`objects[].bbox` and points `background` at the SVG file.

    python scripts/sync_scene_bboxes.py

Pure stdlib. Run after editing any scene artwork.
"""
from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "apps" / "web" / "public" / "scenes"
SKIP = {"dictionary.json", "index.json", "map.json", "vocab-index.json"}


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _groups(svg_path: Path) -> dict[str, list[int]]:
    root = ET.parse(svg_path).getroot()
    groups: dict[str, list[int]] = {}
    for element in root.iter():
        if _local(element.tag) != "g":
            continue
        oid = element.get("id")
        raw = element.get("data-bbox")
        if not oid or not raw:
            continue
        try:
            bbox = [int(float(v)) for v in raw.split(",")]
        except ValueError:
            raise SystemExit(f"{svg_path.name}: bad data-bbox on {oid}: {raw!r}")
        if len(bbox) != 4:
            raise SystemExit(f"{svg_path.name}: data-bbox needs 4 values on {oid}: {raw!r}")
        groups[oid] = bbox
    return groups


def main() -> int:
    errors: list[str] = []
    for path in sorted(SCENES.glob("*.json")):
        if path.name in SKIP:
            continue
        svg_path = SCENES / f"{path.stem}-bg.svg"
        if not svg_path.exists():
            errors.append(f"{svg_path.name}: missing SVG")
            continue
        groups = _groups(svg_path)
        scene = json.loads(path.read_text(encoding="utf-8"))
        scene["background"] = f"/scenes/{svg_path.name}"

        used: set[str] = set()
        for obj in scene.get("objects", []):
            oid = obj["id"]
            if oid in groups:
                obj["bbox"] = groups[oid]
                used.add(oid)
            else:
                obj["bbox"] = [0, 0, 0, 0]
        for oid in groups:
            if oid not in used:
                errors.append(f"{svg_path.name}: group {oid!r} has no matching object in {path.name}")

        path.write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        placed = sum(1 for o in scene["objects"] if o["bbox"] != [0, 0, 0, 0])
        print(f"{path.name}: {placed}/{len(scene['objects'])} hotspots from {svg_path.name}")

    for error in errors:
        print(f"ERROR {error}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
