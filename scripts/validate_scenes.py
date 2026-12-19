"""Validate Places scene data and the generated scene registry.

Pure stdlib so it can run in CI without the API virtualenv:

    python scripts/validate_scenes.py

Errors (exit 1) cover broken references and malformed data. Warnings (exit 0)
flag things a human should look at, such as one-way exits or hotspots that
overlap an object.
"""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "apps" / "web" / "public" / "scenes"
SKIP = {"dictionary.json", "index.json", "map.json", "vocab-index.json"}
PUNCTUATION = re.compile(r"^[\s、。，．！？!?「」『』（）()・：:；;―〜~]+$")


def _load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _valid_bbox(bbox, width: int, height: int) -> bool:
    return (
        isinstance(bbox, list)
        and len(bbox) == 4
        and all(isinstance(v, (int, float)) for v in bbox)
        and bbox[0] >= 0
        and bbox[1] >= 0
        and bbox[2] > 0
        and bbox[3] > 0
        and bbox[0] + bbox[2] <= width
        and bbox[1] + bbox[3] <= height
    )


def _overlap(a: list, b: list) -> int:
    x = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    y = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return x * y


def _svg_groups(path: Path) -> dict[str, list[int]] | None:
    """Return {group id: data-bbox} from a scene SVG, or None if unreadable."""
    try:
        root = ET.parse(path).getroot()
    except (ET.ParseError, OSError):
        return None
    groups: dict[str, list[int]] = {}
    for element in root.iter():
        if element.tag.rsplit("}", 1)[-1] != "g":
            continue
        oid, raw = element.get("id"), element.get("data-bbox")
        if not oid or not raw:
            continue
        try:
            bbox = [int(float(v)) for v in raw.split(",")]
        except ValueError:
            return None
        if len(bbox) == 4:
            groups[oid] = bbox
    return groups


FORBIDDEN_SVG_TAGS = {
    "text", "tspan", "image", "foreignObject", "script",
    "linearGradient", "radialGradient", "filter", "feGaussianBlur",
    "pattern", "mask", "clipPath", "animate", "animateTransform", "set",
}


def _local_tag(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _svg_art_errors(path: Path, sid: str) -> list[str]:
    """Flag artwork that breaks the flat-vector style in docs/scene-art-style.md."""
    errors: list[str] = []
    root = ET.parse(path).getroot()
    if _local_tag(root.tag) != "svg":
        return [f"{sid}: {path.name} root element is not <svg>"]
    if root.get("viewBox") != "0 0 960 540":
        errors.append(f"{sid}: {path.name} viewBox is not 0 0 960 540")
    if root.get("width") != "960" or root.get("height") != "540":
        errors.append(f"{sid}: {path.name} width/height is not 960/540")

    for element in root.iter():
        tag = _local_tag(element.tag)
        if tag in FORBIDDEN_SVG_TAGS:
            errors.append(f"{sid}: {path.name} uses forbidden <{tag}>")
        for key, value in element.attrib.items():
            if _local_tag(key) == "href" and value and not value.startswith("#"):
                errors.append(f"{sid}: {path.name} has external reference {value!r}")
            if "url(" in value:
                errors.append(f"{sid}: {path.name} uses url() in {key}={value!r}")
        if tag != "g" and (element.get("id") or element.get("data-bbox")):
            errors.append(f"{sid}: {path.name} has id/data-bbox on non-group <{tag}>")

    for element in root.iter():
        if _local_tag(element.tag) == "g":
            if bool(element.get("id")) != bool(element.get("data-bbox")):
                errors.append(f"{sid}: {path.name} group needs both id and data-bbox")
    return errors


def validate() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    index_path = SCENES / "index.json"
    if not index_path.exists():
        return ["index.json is missing — run scripts/generate_scene_furigana.py"], warnings

    manifest = _load(index_path)
    if not isinstance(manifest, list) or not manifest:
        return ["index.json must be a non-empty array"], warnings

    ids = [m.get("id") for m in manifest]
    if len(set(ids)) != len(ids):
        errors.append("index.json contains duplicate ids")
    ids = set(ids)

    file_by_id: dict[str, Path] = {}
    for m in manifest:
        src = m.get("src")
        if not src or not src.startswith("/scenes/"):
            errors.append(f"{m.get('id')}: invalid src {src!r}")
            continue
        path = SCENES / src.removeprefix("/scenes/")
        if not path.exists():
            errors.append(f"{m.get('id')}: {path.name} does not exist")
            continue
        file_by_id[m["id"]] = path
        for field in ("name", "nameJa", "background"):
            if not m.get(field):
                errors.append(f"{m['id']}: index.json is missing {field}")

    for path in sorted(SCENES.glob("*.json")):
        if path.name not in SKIP and path not in file_by_id.values():
            warnings.append(f"{path.name}: scene file is not listed in index.json")

    scenes: dict[str, dict] = {}
    for sid, path in file_by_id.items():
        scene = _load(path)
        scenes[sid] = scene
        if scene.get("id") != sid:
            errors.append(f"{path.name}: id {scene.get('id')!r} != registry id {sid!r}")
        for field in ("name", "nameJa", "width", "height", "background"):
            if not scene.get(field):
                errors.append(f"{sid}: missing {field}")
        width, height = scene.get("width", 0), scene.get("height", 0)

        object_ids = set()
        for obj in scene.get("objects", []):
            oid = obj.get("id")
            if not oid:
                errors.append(f"{sid}: object with no id")
                continue
            if oid in object_ids:
                errors.append(f"{sid}: duplicate object id {oid!r}")
            object_ids.add(oid)
            vocab = obj.get("vocab") or {}
            for field in ("word", "reading", "meaning", "jlpt", "example"):
                if not vocab.get(field):
                    errors.append(f"{sid}/{oid}: vocab is missing {field}")
            bbox = obj.get("bbox")
            if bbox == [0, 0, 0, 0]:
                # Deliberate "list-only" vocab: shown in the word panel but not
                # placed on the scene image.
                continue
            if not _valid_bbox(bbox, width, height):
                errors.append(f"{sid}/{oid}: invalid bbox {bbox}")

        # The SVG is the source of truth for hotspot geometry.
        background = scene.get("background", "")
        if not background.startswith("/scenes/") or not background.endswith(".svg"):
            errors.append(f"{sid}: background is not a scene SVG: {background!r}")
        else:
            svg_path = SCENES / background.removeprefix("/scenes/")
            if not svg_path.exists():
                errors.append(f"{sid}: {svg_path.name} does not exist")
            else:
                groups = _svg_groups(svg_path)
                if groups is None:
                    errors.append(f"{sid}: cannot parse {svg_path.name}")
                else:
                    errors.extend(_svg_art_errors(svg_path, sid))
                    for oid in groups:
                        if oid not in object_ids:
                            errors.append(f"{sid}: SVG group {oid!r} has no matching object")
                    for obj in scene.get("objects", []):
                        oid = obj["id"]
                        expected = groups.get(oid)
                        actual = obj.get("bbox")
                        if expected is None and actual != [0, 0, 0, 0]:
                            errors.append(f"{sid}/{oid}: clickable hotspot has no SVG group")
                        elif expected is not None and expected != actual:
                            errors.append(
                                f"{sid}/{oid}: bbox {actual} != SVG data-bbox {expected}"
                            )

        seen_targets = set()
        for conn in scene.get("connections", []):
            target = conn.get("to")
            if target not in ids:
                errors.append(f"{sid}: connection points to unknown place {target!r}")
                continue
            if target in seen_targets:
                errors.append(f"{sid}: duplicate connection to {target!r}")
            seen_targets.add(target)
            if not conn.get("label"):
                errors.append(f"{sid} -> {target}: missing label")
            if not _valid_bbox(conn.get("bbox"), width, height):
                errors.append(f"{sid} -> {target}: invalid bbox {conn.get('bbox')}")
                continue
            target_scene = scenes.get(target) or _load(file_by_id[target])
            reciprocal = any(c.get("to") == sid for c in target_scene.get("connections", []))
            if not reciprocal:
                warnings.append(f"{sid} -> {target}: no return connection")
            # An exit drawn on a door/threshold/floor belonging to a single
            # object (e.g. the conbini door inside the convenience-store
            # building) is intentional: the object stays tappable everywhere
            # else. Only flag exits that straddle object edges.
            contained = any(
                obj.get("bbox")
                and conn["bbox"][0] >= obj["bbox"][0]
                and conn["bbox"][1] >= obj["bbox"][1]
                and conn["bbox"][0] + conn["bbox"][2] <= obj["bbox"][0] + obj["bbox"][2]
                and conn["bbox"][1] + conn["bbox"][3] <= obj["bbox"][1] + obj["bbox"][3]
                for obj in scene.get("objects", [])
            )
            if not contained:
                for obj in scene.get("objects", []):
                    area = _overlap(conn["bbox"], obj.get("bbox", [0, 0, 0, 0]))
                    if area:
                        warnings.append(
                            f"{sid} -> {target}: exit overlaps object {obj.get('id')} ({area} px²)"
                        )

        for npc in scene.get("npcs", []):
            nid = npc.get("id")
            if not nid or not npc.get("label") or not npc.get("greetingJa"):
                errors.append(f"{sid}: npc missing id/label/greetingJa: {npc!r}")
            if not _valid_bbox(npc.get("bbox"), width, height):
                errors.append(f"{sid}/{nid}: invalid npc bbox {npc.get('bbox')}")
            if not npc.get("lines"):
                errors.append(f"{sid}/{nid}: npc has no dialogue lines")

        for sign in scene.get("signs", []):
            if not sign.get("text"):
                errors.append(f"{sid}: sign missing text: {sign!r}")
            if not _valid_bbox(sign.get("bbox"), width, height):
                errors.append(f"{sid}/{sign.get('id')}: invalid sign bbox {sign.get('bbox')}")

        if not scene.get("connections"):
            warnings.append(f"{sid}: no connections (island)")

    # Minimap and palette datasets must stay in sync with the scene registry.
    map_path = SCENES / "map.json"
    if not map_path.exists():
        errors.append("map.json is missing — run scripts/generate_scene_furigana.py")
    else:
        map_data = _load(map_path)
        node_ids: set[str] = set()
        for node in map_data.get("nodes", []):
            nid = node.get("id")
            node_ids.add(nid)
            expected = sum(
                1
                for obj in scenes.get(nid, {}).get("objects", [])
                if obj.get("bbox") and not all(v == 0 for v in obj["bbox"][:4])
            )
            if node.get("objectCount") != expected:
                errors.append(
                    f"map.json node {nid!r} has objectCount {node.get('objectCount')!r}, "
                    f"expected {expected}"
                )
        for sid in ids:
            if sid not in node_ids:
                errors.append(f"map.json has no node for place {sid!r}")
        for edge in map_data.get("edges", []):
            for key in ("from", "to"):
                if edge.get(key) not in ids:
                    errors.append(f"map.json has an unknown {key} place {edge.get(key)!r}")

        landmark_ids: set[str] = set()
        for landmark in map_data.get("landmarks", []):
            lid = landmark.get("id")
            if not lid or lid in landmark_ids:
                errors.append(f"map.json has a duplicate/blank landmark id {lid!r}")
            landmark_ids.add(lid)
            if not (0 <= landmark.get("x", -1) <= 100 and 0 <= landmark.get("y", -1) <= 100):
                errors.append(f"map.json landmark {lid!r} has coordinates outside 0-100")
        for road in map_data.get("roads", []):
            for point in road:
                if not (isinstance(point, list) and len(point) == 2):
                    errors.append(f"map.json roads has an invalid point {point!r}")
        for field in ("river", "rail"):
            for point in map_data.get(field, []):
                if not (isinstance(point, list) and len(point) == 2):
                    errors.append(f"map.json {field} has an invalid point {point!r}")

    vocab_path = SCENES / "vocab-index.json"
    if not vocab_path.exists():
        errors.append("vocab-index.json is missing — run scripts/generate_scene_furigana.py")
    else:
        for item in _load(vocab_path).get("items", []):
            sid = item.get("placeId")
            if sid not in ids:
                errors.append(f"vocab-index.json has unknown place {sid!r}")
                continue
            obj_ids = {o.get("id") for o in scenes.get(sid, {}).get("objects", [])}
            if item.get("objectId") not in obj_ids:
                errors.append(
                    f"vocab-index.json references unknown object {item.get('objectId')!r} in {sid}"
                )

    # Every tappable segment must resolve to a definition, otherwise RubyText
    # falls back to "No definition in this word list yet."
    dict_path = SCENES / "dictionary.json"
    if not dict_path.exists():
        errors.append("dictionary.json is missing — run scripts/generate_scene_furigana.py")
    else:
        entries = _load(dict_path).get("entries", {})

        def defined(segment: dict) -> bool:
            if PUNCTUATION.match(segment.get("ruby", "")):
                return True
            # Same key -> base -> ruby precedence as RubyText.lookup().
            entry = entries.get(segment.get("key") or "")
            if not entry and segment.get("base"):
                entry = entries.get(segment["base"])
            if not entry:
                entry = entries.get(segment.get("ruby"))
            return bool(entry and entry.get("meaning"))

        for sid, scene in scenes.items():
            groups = [("story", s) for s in scene.get("storyFurigana", [])]
            for obj in scene.get("objects", []):
                vocab = obj.get("vocab") or {}
                groups.append(("example", vocab.get("exampleFurigana", [])))
                groups.extend(("example", s) for s in vocab.get("examplesFurigana", []))
            for label, segments in groups:
                for segment in segments or []:
                    if not defined(segment):
                        errors.append(
                            f"{sid}: {label} segment {segment.get('ruby')!r} has no definition"
                        )

    return errors, warnings


def main() -> int:
    errors, warnings = validate()
    for warning in warnings:
        print(f"WARN  {warning}")
    for error in errors:
        print(f"ERROR {error}")
    print(f"{len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
