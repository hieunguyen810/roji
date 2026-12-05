from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.cache import close_cache, init_cache
from app.core.config import settings
from app.core.db import init_db
from app.routers import (
    ai,
    compounds,
    expressions,
    explore,
    grammar,
    kanji,
    kana,
    learning,
    nlp,
    radicals,
    search,
    sentences,
    words,
)

ROOT = Path(__file__).resolve().parents[3]
STROKE_DIR = ROOT / "data" / "raw" / "japanese-language-data" / "enrichment" / "stroke-order"


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await init_cache()
    yield
    await close_cache()


app = FastAPI(
    title="Roji API",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai.router, prefix="/api/v1", tags=["ai"])
app.include_router(kanji.router, prefix="/api/v1", tags=["kanji"])
app.include_router(words.router, prefix="/api/v1", tags=["words"])
app.include_router(kana.router, prefix="/api/v1", tags=["kana"])
app.include_router(learning.router, prefix="/api/v1", tags=["learning"])
app.include_router(radicals.router, prefix="/api/v1", tags=["radicals"])
app.include_router(nlp.router, prefix="/api/v1", tags=["nlp"])
app.include_router(grammar.router, prefix="/api/v1", tags=["grammar"])
app.include_router(sentences.router, prefix="/api/v1", tags=["sentences"])
app.include_router(compounds.router, prefix="/api/v1", tags=["compounds"])
app.include_router(expressions.router, prefix="/api/v1", tags=["expressions"])
app.include_router(explore.router, prefix="/api/v1", tags=["explore"])
app.include_router(search.router, prefix="/api/v1", tags=["search"])

if STROKE_DIR.exists():
    app.mount("/static/stroke-order", StaticFiles(directory=str(STROKE_DIR)), name="stroke-order")


@app.get("/healthz")
async def healthz() -> dict:
    return {"status": "ok", "env": settings.APP_ENV}


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "env": settings.APP_ENV}
