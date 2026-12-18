# LiftIQ

A web app to log workouts, food and body weight. It calculates a nutrition plan, finds plateaus, suggests the next weights, writes weekly and monthly reports (also as PDF) and has an AI coach that knows your own data.

**Rule of the project: compute in code, explain with AI.** Every number on screen comes from tested Python or SQL. The AI only writes the words around it.

- How it works and why: [docs/VIVA_GUIDE.md](docs/VIVA_GUIDE.md)
- What is done and what is open: [docs/PROGRESS.md](docs/PROGRESS.md)
- Demo: [docs/DEMO_CHECKLIST.md](docs/DEMO_CHECKLIST.md)

## Stack

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind 4, React Router, TanStack Query, React Hook Form + Zod, Recharts |
| Backend | Python 3.14, FastAPI, SQLAlchemy + psycopg 3, ReportLab + matplotlib |
| Database and sign-in | Supabase (PostgreSQL with row level security, Auth) |
| AI | Gemini or Grok, chosen with an environment variable |
| Tests | pytest, Vitest, Playwright |

## Architecture

```
 Browser: React app
   |                                  |
   | sign in, simple reads/writes     | /api/*  (Bearer: Supabase access token)
   v                                  v
 Supabase                           FastAPI
   Auth ---- public key (JWKS) --->   1. checks the token
   PostgreSQL <---------------------  2. SQL as the signed-in user (RLS applies)
   row level security on every table  3. calculates: plan, trends, reports, coach rules
                                      4. asks the AI for wording, checks the answer
                                          |
                                          v
                                        Gemini or Grok
```

In development Vite forwards `/api` to FastAPI. In production Vercel does.

```
src/                  frontend (pages, components, hooks, lib)
backend/app/          routers -> services -> core (auth, db, limits, errors), prompts for the AI
backend/tests/        backend tests
supabase/migrations/  database schema, in filename order. seed.sql: 100 exercises
e2e/                  one test of the main path in a real browser
docs/                 guide, progress, completion spec, early design mock-ups
```

`liftiq_architecture_implementation_plan.md` is the original plan. The project differs from it: see "Differences from the proposal" in the guide.

## Set up

You need Node.js 24, Python 3.14 and a Supabase project.

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cp .env.example .env
cp backend/.env.example backend/.env
```

1. **Database (new project only):** run every file of `supabase/migrations/` in filename order in the Supabase SQL editor, then `supabase/seed.sql`.
2. **Environment:** fill in both `.env` files (next section).
3. **Password reset:** Supabase -> Authentication -> URL Configuration -> Redirect URLs: add `http://localhost:3000/reset-password`.

## Environment variables

Frontend: `.env` locally, Project Settings on Vercel. These end up in the browser, so **never put a secret in a `VITE_` variable**.

| Variable | Local | Production (Vercel) |
|---|---|---|
| `VITE_SUPABASE_URL` | project URL | the same |
| `VITE_SUPABASE_ANON_KEY` | anon or publishable key | the same |
| `VITE_API_BASE` | leave out (`/api`) | leave out |

Backend: `backend/.env` locally, Environment on Render. All of these stay on the server.

| Variable | Local | Production (Render) |
|---|---|---|
| `DATABASE_URL` | Supabase -> Connect -> Transaction pooler (port 6543) | the same. The direct connection needs IPv6, which Render does not have |
| `SUPABASE_URL` | project URL | the same |
| `SUPABASE_SERVICE_ROLE_KEY` | only for deleting accounts and the demo script | needed |
| `SUPABASE_JWT_SECRET` | leave empty. Only for old projects that sign tokens with HS256 | leave out |
| `AI_PROVIDER` | `gemini` or `grok` | the same |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | for `gemini` | for `gemini` |
| `XAI_API_KEY`, `XAI_MODEL` | for `grok` | for `grok` (add them by hand) |
| `AI_TIMEOUT_SECONDS` | optional, 30 | optional |
| `AI_HOURLY_LIMIT`, `AI_DAILY_LIMIT` | optional, 10 and 50 per user | set in `render.yaml` |
| `ALLOWED_ORIGINS` | `["http://localhost:3000"]` | `["https://your-app.vercel.app"]` |
| `PYTHON_VERSION` | not used | set in `render.yaml` |

Only for development: `FASTAPI_PROXY_TARGET` (another address for FastAPI, default `http://127.0.0.1:8000`) and `TEST_DATABASE_URL` (see Test). The end-to-end test sets all its own values and ignores both `.env` files.

## Run

Two terminals, both in the repository root:

```sh
backend/.venv/bin/uvicorn app.main:app --app-dir backend --port 8000 --reload
```

```sh
npm run dev
```

Open http://localhost:3000. The API documentation is at http://127.0.0.1:8000/docs.

**Demo account** with 8 weeks of data: `cd backend && .venv/bin/python scripts/seed_demo_user.py --confirm`. It writes to the database in `backend/.env` and prints the password once. Running it again replaces only the demo data.

## Test

```sh
npm run lint && npm test && npm run build
cd backend && .venv/bin/python -m pytest -q
```

The database tests are skipped unless `TEST_DATABASE_URL` is set. **Never point it at the real project.** With Docker running, the local Supabase is made for this:

```sh
npm run test:e2e:db      # starts Supabase on this computer, with all migrations
npm run test:e2e         # main path in Google Chrome, AI replaced by fixed answers
cd backend && TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres .venv/bin/python -m pytest -q
npm run test:e2e:stop
```

GitHub Actions runs all of this on every push.

## Deploy

Order matters, because each part needs the address of the one before.

**0. Before the first deploy**

- Apply every migration to the Supabase project (SQL editor, filename order).
- Replace keys that were ever shared or shown: Supabase service-role key, database password, Gemini key. Update `backend/.env` afterwards.
- Push the code to GitHub.

**1. Backend on Render**

1. New -> Blueprint -> choose the repository. Render reads `render.yaml`. Change `region` there first if Singapore is far from your Supabase project.
2. Enter the values it asks for. For `ALLOWED_ORIGINS` use `["http://localhost:3000"]` for now.
3. When it is live, open `https://<your-service>.onrender.com/health`. It must answer `{"status":"ok"}`.

**2. Frontend on Vercel**

1. In `vercel.json`, replace `your-render-service.invalid` with `<your-service>.onrender.com`. Commit and push. Until then every `/api` call fails on purpose: a placeholder must never receive a user's token.
2. Vercel -> Add New Project -> choose the repository. Vercel reads `vercel.json`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Production and Preview. Deploy.

**3. Connect them**

1. Render -> Environment: `ALLOWED_ORIGINS` = `["https://<your-app>.vercel.app"]`.
2. Supabase -> Authentication -> URL Configuration: Site URL = `https://<your-app>.vercel.app`. Redirect URLs: add `https://<your-app>.vercel.app/reset-password` and keep the localhost one.

**4. Check**

- `https://<your-app>.vercel.app/api/v1/me` answers 401 with `"code":"unauthorized"`. A web page instead means the rewrite is wrong.
- Sign in, reload on `/reports` (no 404), create a plan, download a PDF, ask the coach.
- In the browser's console there are no "Content Security Policy" errors. A custom Supabase domain must be added to `connect-src` in `vercel.json`.

**Good to know**

- Render's free plan sleeps after 15 minutes without requests. The next one can take a minute and the app may show an error first. Open `/health` before a demo.
- Supabase pauses free projects after about a week without use, and its built-in mail server sends only a few messages per hour.
- To go back to an earlier version, use Rollback on Render and Instant Rollback on Vercel. Migrations are not rolled back.
