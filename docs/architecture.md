# Architecture Notes

To be expanded in Phase 1+. High-level overview lives in `AGENTS.md`.

## Backend Layers

```
apps/api/app/
├── main.py          # FastAPI app, middleware, router registration
├── core/            # config, db session, auth helpers
├── routers/         # HTTP endpoints (thin)
├── services/        # business logic (tokenize, furigana, srs)
├── models/          # SQLAlchemy ORM models
└── schemas/         # Pydantic request/response (add in Phase 1)
```

## Frontend Layers

```
apps/web/src/
├── app/             # Next.js App Router pages
├── components/      # React components (add in Phase 2: RubyText, etc.)
├── lib/             # API client, utils, stores
└── styles/          # global CSS
```
