import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


async def _get(path: str, params: dict | None = None) -> dict:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get(path, params=params)
    assert res.status_code == 200
    return res.json()


@pytest.mark.asyncio
async def test_topics_meta_counts() -> None:
    meta = await _get("/api/v1/explore/topics/meta")
    assert meta["count"] == 60
    assert meta["counts_by_category"] == {"history": 20, "geography": 20, "literature": 20}
    assert sum(meta["counts_by_level"].values()) == 60


@pytest.mark.asyncio
async def test_topics_unique_ids_and_enrichment() -> None:
    data = await _get("/api/v1/explore/topics", {"limit": 200})
    items = data["items"]
    assert data["total"] == 60
    assert len({t["id"] for t in items}) == 60
    for t in items:
        assert t["japanese"] and t["english"] and t["reading_hiragana"]
        assert len(t["key_terms"]) >= 3


@pytest.mark.asyncio
async def test_every_history_era_has_a_topic() -> None:
    eras = await _get("/api/v1/explore/history/eras")
    assert all(e["topicIds"] for e in eras["items"])
    # Previously empty eras now link to their passages.
    for era_id, topic_id in {
        "asuka": "EX-HIST-00011",
        "nara": "EX-HIST-00012",
        "taisho": "EX-HIST-00014",
    }.items():
        detail = await _get(f"/api/v1/explore/history/eras/{era_id}")
        assert any(t["id"] == topic_id for t in detail["topics"])


@pytest.mark.asyncio
async def test_geography_topics_cover_all_regions() -> None:
    data = await _get(
        "/api/v1/explore/topics", {"category": "geography", "limit": 50}
    )
    regions = {r for t in data["items"] for r in t["geo"]["regionIds"]}
    assert regions == {
        "hokkaido", "tohoku", "kanto", "chubu",
        "kinki", "chugoku", "shikoku", "kyushu-okinawa",
    }
    # The Tohoku topic (previously uncovered region) is linked to its point.
    tohoku = next(t for t in data["items"] if t["id"] == "EX-GEO-00011")
    assert "sanriku" in tohoku["geo"]["pointIds"]
    assert 2 in tohoku["geo"]["prefectureIds"]
