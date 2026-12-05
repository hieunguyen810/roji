import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_math_meta_and_fields() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        meta = (await client.get("/api/v1/explore/math/meta")).json()
        fields = (await client.get("/api/v1/explore/math/fields")).json()
    assert meta["count"] == 12
    assert meta["grades"] == ["小学5年", "小学6年"]
    assert meta["diagrams"] == ["fraction", "area", "volume", "circle", "proportion", "balance"]
    assert fields["total"] == 5


@pytest.mark.asyncio
async def test_math_units_filters() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        all_units = (await client.get("/api/v1/explore/math/units")).json()
        g6 = (await client.get("/api/v1/explore/math/units", params={"grade": "小学6年"})).json()
        geometry = (await client.get("/api/v1/explore/math/units", params={"field": "図形"})).json()
    assert all_units["total"] == 12
    assert g6["total"] == 6
    assert all(u["grade"] == "小学6年" for u in g6["items"])
    assert geometry["total"] >= 2
    assert all(u["field"] == "図形" for u in geometry["items"])


@pytest.mark.asyncio
async def test_math_unit_shape() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/math/units/circle")
    assert res.status_code == 200
    unit = res.json()
    assert unit["nameJa"] == "円の面積と円周"
    assert unit["name"]["en"] == "Area and Circumference of a Circle"
    assert unit["question"]["ja"]
    assert unit["description"]["en"]
    assert unit["example"]["ja"]
    assert len(unit["concepts"]) >= 3
    assert len(unit["steps"]) >= 3
    assert len(unit["check"]) == 2
    for q in unit["check"]:
        assert 0 <= q["answer"] < len(q["choices"])
        assert q["hint"]["ja"]


@pytest.mark.asyncio
async def test_math_unit_not_found() -> None:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/explore/math/units/nope")
    assert res.status_code == 404
