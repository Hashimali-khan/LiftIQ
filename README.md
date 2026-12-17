# LiftIQ

React 19 / TypeScript / Vite frontend, Supabase Auth and PostgreSQL with RLS and RPC, and Python FastAPI for Gemini operations. The revised `liftiq_fastapi_implementation_plan.md` is the implementation baseline; the older Next.js/Grok examples are superseded.

For the complete architecture, file-by-file repository guide, implementation status, data flows, setup instructions, and viva preparation, read [liftiq_fastapi_implementation_plan.md](./liftiq_fastapi_implementation_plan.md).

## Local development

Requires Node.js and Python 3.11+ (verified here with Python 3.14).

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```

Fill in **backend/.env** (see `backend/.env.example` for every variable):

- `SUPABASE_URL`: required. Without it every API route answers 503.
- `DATABASE_URL`: the Supabase pooler connection string. Without it, AI limits are only kept in memory.
- `AI_PROVIDER` (`gemini` or `grok`) with that provider's key and model name.
- `SUPABASE_SERVICE_ROLE_KEY`: needed only for account deletion.
- `SUPABASE_JWT_SECRET`: only for projects that still sign tokens with the legacy HS256 secret.

The root `.env` (see `.env.example`) holds only public `VITE_` values. Never put a secret in a `VITE_` variable.

Database: apply `supabase/migrations/*.sql` in filename order, then `supabase/seed.sql`. Progress and exact steps are in [docs/PROGRESS.md](./docs/PROGRESS.md).

Run these in separate terminals from the repository root:

```sh
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

```sh
npm run dev
```

For password-reset emails, add `http://localhost:3000/reset-password` to Supabase -> Authentication -> URL Configuration -> Redirect URLs.

Open http://localhost:3000. Vite proxies `/api` to http://127.0.0.1:8000; `FASTAPI_PROXY_TARGET` can override that server-side target. Existing HMR/watch settings are preserved. API docs: http://127.0.0.1:8000/docs. Liveness: `curl http://127.0.0.1:8000/health`.

## Checks

```sh
cd backend
.venv/bin/python -m pytest -q
```

Database tests are skipped unless `TEST_DATABASE_URL` points at a disposable database with the migrations applied. Never use the real project.

From the repository root: `npm run lint`, `npm test` and `npm run build`.

## API and submission scope

- `GET /health`: public liveness check.
- `GET /api/v1/me`: profile, latest weight and active nutrition plan (`null` until one exists).
- `DELETE /api/v1/me`: permanently deletes the caller's account. Needs `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.
- `POST /api/v1/coach/chat` `{message, history}`: general coaching, not personalised yet.
- `POST /api/v1/plans/generate` `{goal, pace_kg_per_week}`: saves and activates a nutrition plan. Without a usable AI answer it saves the calculated baseline.
- `GET /api/v1/plans/preview?goal=&pace_kg_per_week=`: the calculated baseline only. Saves nothing.
- `GET /api/v1/plans`, `GET /api/v1/plans/active`, `POST /api/v1/plans/{id}/activate`: plan history.
- `POST /api/v1/food/estimate` `{text}`: AI meal estimate, one item per food. Saves nothing.
- `GET /api/v1/food/summary?from=&to=&tz=`: totals per day, the target that was active that day, and adherence.

Every `/api/v1` route requires a verified Supabase access token and AI calls are limited per user (default 10 an hour, 50 a day). Errors use `{"error":{"code":"...","message":"..."}}`: 401 not signed in, 413 oversized body, 422 invalid input, 429 limit reached, 502 invalid AI output, 503 not configured or unavailable, 504 timeout. Provider details are never returned.

Many widgets still show demo data. [docs/PROGRESS.md](./docs/PROGRESS.md) tracks what is left.

## Deployment

Build the frontend with `npm run build`; run FastAPI using the Uvicorn command above. Route `/api/*` to FastAPI and other paths to the frontend behind HTTPS. Express remains only the temporary SPA host (`NODE_ENV=production npm start`); it returns an explicit configuration error for `/api` if the reverse proxy is missing. Deploy health probes against FastAPI `/health`, keep backend credentials in server environment variables, and configure exact production CORS origins.
