import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_readings_list_is_lightweight_with_metadata() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/learning/readings", params={"limit": 5})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 26
    assert len(data["items"]) == 5
    first = data["items"][0]
    assert first["title_ja"]
    assert first["char_count"] > 100
    assert first["paragraph_count"] >= 3
    assert "paragraphs" not in first
    assert "vocabulary" not in first


@pytest.mark.asyncio
async def test_readings_level_filter_and_all() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        n5 = (await client.get("/api/v1/learning/readings", params={"level": "N5"})).json()
        all_levels = (
            await client.get("/api/v1/learning/readings", params={"level": "all"})
        ).json()
    assert n5["total"] == 6
    assert all(i["level"] == "N5" for i in n5["items"])
    assert all_levels["total"] >= 26


@pytest.mark.asyncio
async def test_reading_detail_has_furigana_and_vocabulary() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/learning/readings/RD-N5-00001")
        missing = await client.get("/api/v1/learning/readings/does-not-exist")
    assert res.status_code == 200
    article = res.json()
    assert len(article["paragraphs"]) >= 3
    assert article["paragraphs"][0]["furigana"]
    assert article["paragraphs"][0]["en"]
    assert any(w["meaning"] for w in article["vocabulary"])
    assert missing.status_code == 404
