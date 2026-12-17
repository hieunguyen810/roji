import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_gallery_list_defaults() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 40
    assert len(data["items"]) == 20
    # List payloads omit the heavy per-token vocabulary by default.
    assert all("vocabulary" not in item for item in data["items"])


@pytest.mark.asyncio
async def test_gallery_category_filter() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery", params={"category": "history"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0
    assert all(item["category"] == "history" for item in data["items"])


@pytest.mark.asyncio
async def test_gallery_pagination_disjoint() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        page1 = (await client.get(
            "/api/v1/explore/gallery", params={"limit": 5, "offset": 0}
        )).json()
        page2 = (await client.get(
            "/api/v1/explore/gallery", params={"limit": 5, "offset": 5}
        )).json()
    assert page1["total"] == page2["total"]
    ids1 = {i["id"] for i in page1["items"]}
    ids2 = {i["id"] for i in page2["items"]}
    assert len(ids1) == 5 and len(ids2) == 5
    assert ids1.isdisjoint(ids2)


@pytest.mark.asyncio
async def test_gallery_search_matches_yomi_location_and_temporal() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # title_yomi of JP-arc_nishikie-arcUP4955
        by_yomi = (await client.get(
            "/api/v1/explore/gallery", params={"q": "じだいかがみ"}
        )).json()
        # location of the same item
        by_location = (await client.get(
            "/api/v1/explore/gallery", params={"q": "東京"}
        )).json()
        # temporal value of the same item
        by_temporal = (await client.get(
            "/api/v1/explore/gallery", params={"q": "1897"}
        )).json()
    assert any(i["id"] == "JP-arc_nishikie-arcUP4955" for i in by_yomi["items"])
    assert any(i["id"] == "JP-arc_nishikie-arcUP4955" for i in by_location["items"])
    assert any(i["id"] == "JP-arc_nishikie-arcUP4955" for i in by_temporal["items"])


@pytest.mark.asyncio
async def test_gallery_prefecture_filter() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery", params={"prefecture": 13})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0
    assert all(13 in (i.get("geo") or {}).get("prefectureIds", []) for i in data["items"])


@pytest.mark.asyncio
async def test_gallery_detail_includes_vocabulary() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery/JP-arc_nishikie-arcUP4955")
    assert res.status_code == 200
    data = res.json()
    assert data["vocabulary"]
    assert data["vocabulary"][0]["surface"]


@pytest.mark.asyncio
async def test_gallery_detail_not_found() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery/no-such-item")
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_gallery_meta_counts() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/gallery/meta")
    assert res.status_code == 200
    data = res.json()
    assert data["count"] >= 40
    assert sum(data["counts_by_category"].values()) == data["count"]
