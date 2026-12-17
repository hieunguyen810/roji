import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/explore", tags=["explore"])

DATA_PATH = Path(__file__).resolve().parents[4] / "data" / "explore" / "topics.json"
GALLERY_PATH = Path(__file__).resolve().parents[4] / "data" / "explore" / "gallery.json"
GEO_DIR = DATA_PATH.parent
REGIONS_PATH = GEO_DIR / "japan-regions.json"
PREFECTURES_PATH = GEO_DIR / "japan-prefectures.json"
POINTS_PATH = GEO_DIR / "geo-points.json"
LINKS_PATH = GEO_DIR / "geo-links.json"
ERAS_PATH = GEO_DIR / "history-eras.json"
SCIENCE_PATH = GEO_DIR / "science-units.json"
MATH_PATH = GEO_DIR / "math-units.json"


def _load_json(path: Path, key: str) -> list[dict]:
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        return json.load(f).get(key, [])


@lru_cache(maxsize=1)
def _load() -> list[dict]:
    if not DATA_PATH.exists():
        return []
    with open(DATA_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("topics", [])


@lru_cache(maxsize=1)
def _load_gallery() -> list[dict]:
    if not GALLERY_PATH.exists():
        return []
    with open(GALLERY_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("items", [])


@router.get("/topics")
async def list_topics(
    category: str | None = Query(None),
    level: str | None = Query(None),
    q: str | None = Query(None),
    full: bool = Query(False),
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    items = _load()
    if category:
        items = [t for t in items if (t.get("category") or "").lower() == category.lower()]
    if level:
        items = [t for t in items if (t.get("level") or "").upper() == level.upper()]
    if q:
        ql = q.lower()
        items = [
            t
            for t in items
            if ql in (t.get("japanese") or "").lower()
            or ql in (t.get("english") or "").lower()
            or ql in (t.get("title_ja") or "").lower()
            or ql in (t.get("title_en") or "").lower()
        ]
    total = len(items)
    page = items[offset : offset + limit]
    if not full:
        page = [
            {k: v for k, v in t.items() if k not in ("kanji", "vocabulary")} for t in page
        ]
    return {"total": total, "items": page}


@router.get("/topics/meta")
async def topics_meta():
    if not DATA_PATH.exists():
        return {"count": 0}
    with open(DATA_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("metadata", {})


def _gallery_haystack(g: dict) -> str:
    parts: list[str] = [
        g.get("title_ja") or "",
        g.get("title_yomi") or "",
        g.get("description_ja") or "",
        g.get("reading_hiragana") or "",
        g.get("romaji") or "",
        g.get("database") or "",
    ]
    for field in ("contributor", "location", "temporal"):
        value = g.get(field)
        if isinstance(value, list):
            parts.extend(str(v) for v in value)
        elif value:
            parts.append(str(value))
    return " ".join(parts).lower()


@router.get("/gallery")
async def list_gallery(
    category: str | None = Query(None),
    q: str | None = Query(None),
    prefecture: int | None = Query(None),
    full: bool = Query(False),
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    items = _load_gallery()
    if category:
        items = [g for g in items if (g.get("category") or "").lower() == category.lower()]
    if prefecture is not None:
        items = [
            g
            for g in items
            if prefecture in ((g.get("geo") or {}).get("prefectureIds") or [])
        ]
    if q:
        ql = q.lower()
        items = [g for g in items if ql in _gallery_haystack(g)]
    total = len(items)
    page = items[offset : offset + limit]
    if not full:
        page = [{k: v for k, v in g.items() if k not in ("vocabulary", "kanji")} for g in page]
    return {"total": total, "items": page}


@router.get("/gallery/meta")
async def gallery_meta():
    if not GALLERY_PATH.exists():
        return {"count": 0}
    with open(GALLERY_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("metadata", {})


@router.get("/gallery/{gid}")
async def get_gallery_item(gid: str):
    for g in _load_gallery():
        if g.get("id") == gid:
            return g
    raise HTTPException(status_code=404, detail="gallery item not found")


@router.get("/topics/{tid}")
async def get_topic(tid: str):
    for t in _load():
        if t.get("id") == tid:
            return t
    raise HTTPException(status_code=404, detail="topic not found")


# ---------------------------------------------------------------------------
# Interactive map data
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _load_regions() -> list[dict]:
    return _load_json(REGIONS_PATH, "regions")


@lru_cache(maxsize=1)
def _load_prefectures() -> list[dict]:
    return _load_json(PREFECTURES_PATH, "prefectures")


@lru_cache(maxsize=1)
def _load_points() -> list[dict]:
    return _load_json(POINTS_PATH, "points")


@lru_cache(maxsize=1)
def _load_links() -> dict:
    if not LINKS_PATH.exists():
        return {"byPrefecture": {}, "byRegion": {}, "byLayer": {}}
    with open(LINKS_PATH, encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def _load_scene_names() -> dict[str, str]:
    """Map place id -> Japanese name from the generated scene registry.

    Falls back to reading the scene files directly when index.json has not
    been generated yet.
    """
    scene_dir = GEO_DIR.parents[1] / "apps" / "web" / "public" / "scenes"
    if not scene_dir.exists():
        return {}
    index_path = scene_dir / "index.json"
    if index_path.exists():
        try:
            with open(index_path, encoding="utf-8") as f:
                entries = json.load(f)
            return {e["id"]: e.get("nameJa", e["id"]) for e in entries}
        except (ValueError, OSError, KeyError, TypeError):
            pass
    names: dict[str, str] = {}
    for path in scene_dir.glob("*.json"):
        if path.name in ("dictionary.json", "index.json"):
            continue
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
            names[path.stem] = data.get("nameJa", path.stem)
        except (ValueError, OSError):
            continue
    return names


@router.get("/geo/meta")
async def geo_meta():
    meta: dict = {"viewBox": "0 0 900 960"}
    if PREFECTURES_PATH.exists():
        with open(PREFECTURES_PATH, encoding="utf-8") as f:
            meta.update(json.load(f).get("metadata", {}))
    meta["regions"] = len(_load_regions())
    meta["prefectures"] = len(_load_prefectures())
    meta["points"] = len(_load_points())
    meta["layers"] = ["地形", "気候", "名産"]
    return meta


@router.get("/geo/regions")
async def list_regions():
    items = _load_regions()
    return {"total": len(items), "items": items}


@router.get("/geo/prefectures")
async def list_prefectures(region: str | None = Query(None)):
    items = _load_prefectures()
    if region:
        items = [p for p in items if p.get("regionId") == region]
    return {"total": len(items), "viewBox": "0 0 900 960", "items": items}


@router.get("/geo/points")
async def list_geo_points(layer: str | None = Query(None)):
    items = _load_points()
    if layer:
        items = [p for p in items if layer in p.get("layers", [])]
    return {"total": len(items), "items": items}


@router.get("/geo/links")
async def geo_links():
    return _load_links()


@router.get("/geo/search")
async def geo_search(q: str = Query(..., min_length=1)):
    ql = q.lower()
    results: list[dict] = []
    for reg in _load_regions():
        if ql in reg["nameJa"] or ql in reg["nameKana"] or ql in str(reg.get("name", {})).lower():
            results.append(
                {"type": "region", "id": reg["id"], "labelJa": reg["nameJa"], "regionId": reg["id"]}
            )
    for pref in _load_prefectures():
        if (ql in pref["nameJa"] or ql in pref.get("nameKana", "")
                or ql in str(pref.get("name", {})).lower() or str(pref["id"]) == q):
            results.append(
                {
                    "type": "prefecture",
                    "id": pref["id"],
                    "labelJa": pref["nameJa"],
                    "regionId": pref["regionId"],
                }
            )
    for pt in _load_points():
        if (
            ql in pt["labelJa"]
            or ql in pt.get("labelKana", "")
            or ql in str(pt.get("label", {})).lower()
        ):
            results.append(
                {
                    "type": "point",
                    "id": pt["id"],
                    "labelJa": pt["labelJa"],
                    "prefectureIds": pt.get("prefectureIds", []),
                }
            )
    for t in _load():
        geo = t.get("geo") or {}
        if geo and (ql in t.get("title_ja", "").lower() or ql in t.get("title_en", "").lower()):
            results.append(
                {
                    "type": "topic",
                    "id": t["id"],
                    "labelJa": t["title_ja"],
                    "prefectureIds": geo.get("prefectureIds", []),
                }
            )
    return {"total": len(results), "items": results[:50]}


@router.get("/geo/prefectures/{pid}")
async def get_prefecture(pid: int):
    pref = next((p for p in _load_prefectures() if p["id"] == pid), None)
    if pref is None:
        raise HTTPException(status_code=404, detail="prefecture not found")

    links = _load_links().get("byPrefecture", {}).get(str(pid), {})
    topic_ids = links.get("topicIds", [])
    gallery_ids = links.get("galleryIds", [])
    place_ids = links.get("placeIds", [])
    related = {
        "topics": [{"id": t["id"], "titleJa": t.get("title_ja"), "title": t.get("title_en")}
                   for t in _load() if t["id"] in topic_ids],
        "gallery": [{"id": g["id"], "titleJa": g.get("title_ja")}
                    for g in _load_gallery() if g["id"] in gallery_ids],
        "places": [{"id": p, "titleJa": _load_scene_names().get(p, p)} for p in place_ids],
    }
    return {**pref, "links": related}


# ---------------------------------------------------------------------------
# History timeline data
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _load_eras() -> list[dict]:
    return _load_json(ERAS_PATH, "eras")


@router.get("/history/eras")
async def list_eras():
    items = _load_eras()
    return {"total": len(items), "items": items}


@router.get("/history/eras/{eid}")
async def get_era(eid: str):
    era = next((e for e in _load_eras() if e["id"] == eid), None)
    if era is None:
        raise HTTPException(status_code=404, detail="era not found")
    topic_ids = era.get("topicIds", [])
    gallery_ids = era.get("galleryIds", [])
    return {
        **era,
        "topics": [
            {"id": t["id"], "titleJa": t.get("title_ja"), "title": t.get("title_en"),
             "japanese": t.get("japanese"), "readingHiragana": t.get("reading_hiragana"),
             "english": t.get("english"), "keyTerms": t.get("key_terms", [])}
            for t in _load() if t["id"] in topic_ids
        ],
        "gallery": [
            {"id": g["id"], "titleJa": g.get("title_ja"), "descriptionJa": g.get("description_ja"),
             "imageUrl": g.get("image_url"), "linkUrl": g.get("link_url"),
             "readingHiragana": g.get("reading_hiragana")}
            for g in _load_gallery() if g["id"] in gallery_ids
        ],
    }


# ---------------------------------------------------------------------------
# Science (理科) inquiry units
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _load_science() -> dict:
    if not SCIENCE_PATH.exists():
        return {"fields": [], "units": [], "metadata": {}}
    with open(SCIENCE_PATH, encoding="utf-8") as f:
        return json.load(f)


@router.get("/science/meta")
async def science_meta():
    return _load_science().get("metadata", {})


@router.get("/science/fields")
async def science_fields():
    items = _load_science().get("fields", [])
    return {"total": len(items), "items": items}


@router.get("/science/units")
async def list_science_units(
    grade: str | None = Query(None),
    field: str | None = Query(None),
):
    items = _load_science().get("units", [])
    if grade:
        items = [u for u in items if u.get("grade") == grade]
    if field:
        items = [u for u in items if u.get("field") == field]
    return {"total": len(items), "items": items}


@router.get("/science/units/{uid}")
async def get_science_unit(uid: str):
    unit = next((u for u in _load_science().get("units", []) if u["id"] == uid), None)
    if unit is None:
        raise HTTPException(status_code=404, detail="science unit not found")
    return unit


# ---------------------------------------------------------------------------
# Mathematics (算数) units
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _load_math() -> dict:
    if not MATH_PATH.exists():
        return {"fields": [], "units": [], "metadata": {}}
    with open(MATH_PATH, encoding="utf-8") as f:
        return json.load(f)


@router.get("/math/meta")
async def math_meta():
    return _load_math().get("metadata", {})


@router.get("/math/fields")
async def math_fields():
    items = _load_math().get("fields", [])
    return {"total": len(items), "items": items}


@router.get("/math/units")
async def list_math_units(
    grade: str | None = Query(None),
    field: str | None = Query(None),
):
    items = _load_math().get("units", [])
    if grade:
        items = [u for u in items if u.get("grade") == grade]
    if field:
        items = [u for u in items if u.get("field") == field]
    return {"total": len(items), "items": items}


@router.get("/math/units/{uid}")
async def get_math_unit(uid: str):
    unit = next((u for u in _load_math().get("units", []) if u["id"] == uid), None)
    if unit is None:
        raise HTTPException(status_code=404, detail="math unit not found")
    return unit
