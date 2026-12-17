import pytest
from httpx import ASGITransport, AsyncClient

import app.routers.ai as ai_router
from app.main import app
from app.services.ai import provider as provider_mod


class FakeProvider:
    async def health(self):
        return {
            "available": True,
            "mode": "local",
            "base": "http://x",
            "model": "m",
            "models": ["m"],
        }

    async def chat(self, messages, *, stream=False, model=None, options=None):
        # echo a deterministic JSON payload
        if "errands" in messages[0]["content"].lower() or "Generate" in messages[-1]["content"]:
            return (
                '{"errands": [{"text": "Buy milk", "dialogue": '
                '[{"speaker": "Clerk", "ja": "いらっしゃいませ", "en": "Welcome"}]}]}'
            )
        return (
            '{"reply_ja": "こんにちは。", "reply_en": "Hello.", '
            '"correction": null, "suggested_words": ["こんにちは"], '
            '"follow_up": "元気ですか？"}'
        )


@pytest.fixture(autouse=True)
def patch_provider(monkeypatch):
    fake = FakeProvider()
    monkeypatch.setattr(provider_mod, "provider", fake)
    monkeypatch.setattr(ai_router, "provider", fake)
    # reset in-memory usage
    import app.services.ai.limits as limits

    limits._MEMORY.clear()


@pytest.mark.asyncio
async def test_ai_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/ai/health")
    assert res.status_code == 200
    assert res.json()["available"] is True


@pytest.mark.asyncio
async def test_scene_npc():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/ai/scene/npc",
            json={"scene_id": "conbini", "user_message": "こんにちは", "level": "N5"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["reply_ja"] == "こんにちは。"
    assert data["segments"]  # furigana attempted (may be empty list but key present)


@pytest.mark.asyncio
async def test_scene_errands():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/ai/scene/errands",
            json={"scene_id": "conbini", "count": 2, "level": "N5"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["errands"][0]["text"] == "Buy milk"
    assert data["cached"] is False


@pytest.mark.asyncio
async def test_input_too_long():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/ai/scene/npc",
            json={"scene_id": "conbini", "user_message": "a" * 3000},
        )
    assert res.status_code == 422