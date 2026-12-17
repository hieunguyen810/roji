import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_science_meta_and_fields() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        meta = (await client.get("/api/v1/explore/science/meta")).json()
        fields = (await client.get("/api/v1/explore/science/fields")).json()
    assert meta["count"] == 12
    assert meta["grades"] == ["小学5年", "小学6年"]
    assert meta["diagrams"] == ["flower", "moon", "combustion", "circuit", "lever", "strata"]
    assert fields["total"] == 5
    assert {f["id"] for f in fields["items"]} >= {"生物", "物理", "化学", "地学", "宇宙"}


@pytest.mark.asyncio
async def test_science_units_filters() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        all_units = (await client.get("/api/v1/explore/science/units")).json()
        g5 = (await client.get("/api/v1/explore/science/units", params={"grade": "小学5年"})).json()
        physics = (
            await client.get("/api/v1/explore/science/units", params={"field": "物理"})
        ).json()
    assert all_units["total"] == 12
    assert g5["total"] == 6
    assert all(u["grade"] == "小学5年" for u in g5["items"])
    assert physics["total"] >= 3
    assert all(u["field"] == "物理" for u in physics["items"])


@pytest.mark.asyncio
async def test_science_unit_shape() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/science/units/moon-sun")
    assert res.status_code == 200
    unit = res.json()
    assert unit["nameJa"] == "月と太陽"
    assert unit["name"]["en"] == "The Moon and the Sun"
    assert unit["question"]["ja"]
    assert unit["description"]["en"]
    assert len(unit["concepts"]) >= 3
    assert len(unit["observe"]) >= 3
    assert len(unit["check"]) == 2
    assert unit["diagramId"] == "moon"
    for q in unit["check"]:
        assert 0 <= q["answer"] < len(q["choices"])
        assert q["hint"]["ja"]


@pytest.mark.asyncio
async def test_science_unit_not_found() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/science/units/nope")
    assert res.status_code == 404
