import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_geo_meta() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/meta")
    assert res.status_code == 200
    data = res.json()
    assert data["prefectures"] == 47
    assert data["regions"] == 8
    assert data["layers"] == ["地形", "気候", "名産"]


@pytest.mark.asyncio
async def test_regions_and_prefectures() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        regions = (await client.get("/api/v1/explore/geo/regions")).json()
        kanto = (await client.get("/api/v1/explore/geo/prefectures?region=kanto")).json()
    assert regions["total"] == 8
    assert {r["id"] for r in regions["items"]} >= {"hokkaido", "kanto", "kyushu-okinawa"}
    assert kanto["total"] == 7
    assert all(p["regionId"] == "kanto" for p in kanto["items"])
    assert all(p["path"].startswith("M") for p in kanto["items"])


@pytest.mark.asyncio
async def test_geo_points_by_layer() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/points", params={"layer": "地形"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0
    assert all("地形" in p["layers"] for p in data["items"])
    assert any(p["id"] == "fuji" for p in data["items"])


@pytest.mark.asyncio
async def test_prefecture_detail_has_links() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/prefectures/19")
    assert res.status_code == 200
    data = res.json()
    assert data["nameJa"] == "山梨県"
    assert data["facts"]["specialty"]["ja"]
    assert "EX-GEO-00002" in [t["id"] for t in data["links"]["topics"]]


@pytest.mark.asyncio
async def test_prefecture_links_include_new_places() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/prefectures/13")
    assert res.status_code == 200
    place_ids = [p["id"] for p in res.json()["links"]["places"]]
    assert "supermarket" in place_ids
    assert "airport" in place_ids


@pytest.mark.asyncio
async def test_prefecture_not_found() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/prefectures/999")
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_geo_search() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/geo/search", params={"q": "富士山"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    assert any(x["id"] == "fuji" and x["type"] == "point" for x in data["items"])


@pytest.mark.asyncio
async def test_history_eras() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/history/eras")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 13
    ids = [e["id"] for e in data["items"]]
    assert ids.index("jomon") < ids.index("yayoi") < ids.index("edo") < ids.index("postwar")
    assert all("summary" in e and "keyEvents" in e for e in data["items"])


@pytest.mark.asyncio
async def test_history_era_detail() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/history/eras/meiji")
    assert res.status_code == 200
    data = res.json()
    assert data["nameJa"] == "明治時代"
    assert any(t["id"] == "EX-HIST-00008" for t in data["topics"])
    assert any(g["id"] == "JP-arc_nishikie-arcUP4955" for g in data["gallery"])


@pytest.mark.asyncio
async def test_history_era_not_found() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/history/eras/nope")
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_topics_have_geo_and_grade() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get(
            "/api/v1/explore/topics", params={"category": "geography", "limit": 50}
        )
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 20
    assert all(t.get("geo", {}).get("prefectureIds") is not None for t in items)
    assert all(t["audience"]["grade"] in ("小学5年", "小学6年") for t in items)
