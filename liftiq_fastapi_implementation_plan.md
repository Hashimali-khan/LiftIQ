# LiftIQ: Complete Project Guide and Viva Handbook

**Project:** LiftIQ (also branded as Kinetic Obsidian)  
**Document purpose:** Project documentation, implementation status, architecture reference, and viva preparation.  
**Assessment date:** 30 October 2026  
**Audience:** Project team, reviewers, demonstrators, and viva examiners.

> **Important:** This document describes the code currently in the repository. It distinguishes working implementation from demo-only UI and future work. The older `liftiq_architecture_implementation_plan.md` describes a proposed Next.js/Serwist/FastAPI/Grok design; it is historical and does not describe the current stack. This guide is the current implementation reference.

## Table of contents

1. [Project at a glance](#1-project-at-a-glance)
2. [What the system does today](#2-what-the-system-does-today)
3. [Technology stack](#3-technology-stack)
4. [Architecture](#4-architecture)
5. [Repository and file-by-file guide](#5-repository-and-file-by-file-guide)
6. [Frontend design and screen behavior](#6-frontend-design-and-screen-behavior)
7. [Backend API reference](#7-backend-api-reference)
8. [AI request flow and validation](#8-ai-request-flow-and-validation)
9. [Database design and security](#9-database-design-and-security)
10. [Workout and PR data flow](#10-workout-and-pr-data-flow)
11. [Implementation status and remaining work](#11-implementation-status-and-remaining-work)
12. [Setup, run, and verify](#12-setup-run-and-verify)
13. [Viva preparation](#13-viva-preparation)
14. [Known limitations and careful claims](#14-known-limitations-and-careful-claims)

## 1. Project at a glance

LiftIQ is a mobile-first strength-training and nutrition tracking web application. Its interface gives an athlete a single place to review a daily dashboard, browse exercises, run a workout, log meals and body weight, and ask a general AI fitness coach for advice.

The current implementation combines:

- A React 19 and TypeScript single-page application built with Vite.
- An Express server that hosts Vite during development and serves the production frontend.
- A separate Python FastAPI service for health checks, meal estimates, and general coaching.
- Google's Gemini API, called only from the Python backend.
- Supabase Auth and PostgreSQL for sign-in and selected fitness records.
- PostgreSQL Row Level Security (RLS), a profile-on-signup trigger, and a set-logging RPC for estimated one-rep max (e1RM) and personal-record (PR) calculation.

This is best described as an **interactive prototype with real authentication/database foundations and a bounded AI API**. It is not yet a complete offline-first PWA or personalized health-coaching product. The AI API is intentionally stateless and does not read user data.

### One-sentence presentation

> LiftIQ is a React-based fitness tracking prototype with Supabase-backed authentication and selected workout, nutrition, and weight persistence, plus a FastAPI service that provides validated Gemini-based meal estimates and general coaching.

### 30-second introduction

> LiftIQ helps a strength-training athlete track workouts, nutrition, and body-weight trends from a mobile-first dashboard. The frontend is React and TypeScript, the database and authentication are Supabase, and AI operations go through a separate FastAPI service so the Gemini credential stays on the server. We have implemented the app shell, login flow, exercise browsing, workout UI, selected database writes, and bounded AI endpoints. Offline synchronization, personalized analytics, reports, and several complete CRUD flows remain future work.

## 2. What the system does today

| Area | Current behavior | Data reality |
|---|---|---|
| Authentication | Email/password sign-up and sign-in, email confirmation resend, persistent Supabase session, sign-out, profile retrieval and update method in context. | Supabase-backed when frontend environment variables and project are configured. |
| Today dashboard | Greeting, readiness cards, activity rings, calorie summary, hydration control, workout launch. | Today's calories can be queried from Supabase; readiness, streak, rings, initial hydration and many targets are illustrative demo values. Hydration is not saved. |
| Exercise library | Fetches preset/custom exercises from the Supabase table; searches by name/target/equipment and filters by muscle group. | Database-backed if the migration/seed are applied and Supabase is configured. The seed contains 100 exercise presets. |
| Workout session | Full-screen workout, set editing/toggling, add-set/exercise controls, elapsed/rest timers, vibration, tonnage summary and PR banner. | Writes are attempted against Supabase for signed-in users. The default workout's exercise-to-database mapping is unreliable; service helpers can hide failed writes. UI state is not durably queued offline. |
| Nutrition | Meal summary and macro display, AI meal estimate, save prompt, delete control, quick-log and other modal UI. | AI estimate is obtained from FastAPI. Confirmed estimate save and some deletion use Supabase. Other displayed meals, date choices, and several quick actions remain demo/local UI. |
| Analytics | Weight input/stepper, weight history, trend visualization, timeframe and metric selectors. | Weight read/upsert is partially wired to Supabase. The chart and most non-weight metrics are illustrative; loaded data does not produce a true seven-day average. |
| Coach | General chat UI, sends the latest conversation context to the FastAPI coach API, displays replies/errors, demo plateau/overload panels. | Gemini replies are general advice. The API does not authenticate the bearer token, query Supabase, or use account telemetry. |
| Desktop cockpit | Alternate desktop dashboard layout with navigation and workout actions. | Mostly a presentation layer populated with sample metrics; it shares the data limitations above. |

## 3. Technology stack

| Layer | Technologies | Role |
|---|---|---|
| Frontend | React 19, TypeScript, Vite 8 | SPA UI, component composition, development server and static production bundle. |
| Styling | Tailwind CSS 4, `@tailwindcss/vite`, custom CSS variables | Responsive utility styling, theme colors, safe-area helpers. |
| Icons and motion | Material Symbols loaded by HTML, `lucide-react`, `motion` dependency | Interface iconography and animation support. Many screen details are rendered with Material Symbols and CSS. |
| Browser data client | `@supabase/supabase-js` | Auth, PostgREST table access, and RPC from the browser using the public anon key and user's Supabase session. |
| Web/API host | Express 4, `tsx`, Vite middleware | Express starts the app; Vite is mounted in development; production serves built static files. It is not the active AI API backend. |
| Python API | FastAPI, Uvicorn, Pydantic Settings, Pydantic, HTTPX | Typed request/response contracts, health route, CORS, body-size limit, API documentation and provider error handling. |
| AI provider | `google-genai` Python SDK (Gemini) | Server-side structured JSON generation for meal estimates and general coaching. |
| Database/Auth | Supabase Auth + PostgreSQL | User identity and profile, exercises, workout records, food entries, weight entries, report schema. |
| Testing | pytest + FastAPI `TestClient`; TypeScript compiler | Backend API tests and frontend type-check. No frontend test runner is configured in `package.json`. |

### Deliberate architecture decisions

1. **Keep the provider key server-side.** `GEMINI_API_KEY` belongs in the ignored backend environment file, never in a browser-exposed `VITE_` variable.
2. **Use direct Supabase access for core app records.** The browser uses its authenticated Supabase client, while PostgreSQL RLS applies ownership checks.
3. **Keep the AI API stateless at this milestone.** The API is explicitly general-purpose and does not claim to know the caller's profile or training history.
4. **Validate both sides of AI JSON.** The provider receives a JSON schema, and Pydantic validates returned JSON locally before it becomes an API response.
5. **Return explicit provider failures.** Missing credentials, timeouts, rate limits, invalid model output and provider unavailability do not become fabricated coaching or nutrition data.

## 4. Architecture

### 4.1 Current runtime architecture

```mermaid
flowchart LR
    Browser["Browser / mobile browser<br/>React + TypeScript SPA"]
    Express["Express host<br/>tsx server.ts"]
    Vite["Vite dev middleware<br/>and frontend build"]
    Proxy["Vite /api proxy"]
    FastAPI["FastAPI / Uvicorn<br/>backend/app"]
    Gemini["Gemini API"]
    SupabaseAuth["Supabase Auth"]
    Postgres["Supabase Postgres<br/>PostgREST + RLS + RPC"]

    Browser -->|"HTML / built JS and CSS"| Express
    Express --> Vite
    Browser -->|"sign-in, session, profile"| SupabaseAuth
    Browser -->|"exercise, workout, food, weight queries"| Postgres
    Browser -->|"/api/coach and /api/estimate-meal"| Proxy
    Proxy --> FastAPI
    FastAPI -->|"Gemini SDK call with server credential"| Gemini
    FastAPI -->|"typed response / explicit errors"| Proxy
    Postgres -->|"RLS and RPC checks"| Browser
```

In development, `npm run dev` invokes `tsx server.ts`. Express mounts Vite's middleware. Vite's `/api` proxy forwards AI requests to FastAPI, by default at `http://127.0.0.1:8000`. FastAPI is a separate process started with Uvicorn.

In production, Express serves the Vite `dist/` output. The current Express host intentionally returns an explicit `api_proxy_required` error for `/api`; a deployment reverse proxy must route `/api/*` to FastAPI. Supabase traffic is direct from the browser to Supabase and does not pass through Express or FastAPI.

### 4.2 Request/data paths at a glance

```mermaid
flowchart TD
    Login["Email sign-up/sign-in"] --> Auth["Supabase Auth"]
    Auth --> Trigger["Postgres signup trigger creates minimal profile"]
    Auth --> Session["Browser session via Supabase JS"]
    Session --> RLS["Supabase tables protected by RLS"]

    Workout["Workout UI"] --> WorkoutService["workoutService.ts"]
    WorkoutService --> SessionRows["workout_sessions"]
    WorkoutService --> ExerciseRows["workout_exercises"]
    WorkoutService --> Rpc["log_workout_set RPC"]
    Rpc --> SetRows["workout_sets + e1RM/PR flags"]

    Food["Meal description"] --> ViteProxy["/api proxy"]
    ViteProxy --> MealAPI["FastAPI estimate-meal"]
    MealAPI --> Gemini["Gemini JSON generation"]
    Gemini --> MealAPI
    MealAPI --> FoodUI["Nutrition UI"]
    FoodUI -->|"after user confirms save"| FoodRows["food_entries in Supabase"]

    CoachUI["Coach chat"] --> CoachAPI["FastAPI coach"]
    CoachAPI --> Gemini
    Gemini --> CoachUI
```

## 5. Repository and file-by-file guide

This inventory covers project-owned files rather than third-party dependencies and generated output. `node_modules/`, `backend/.venv/`, Python caches, pytest cache, and `dist/` are generated or installed directories and are not maintained source modules. Local environment files are deliberately excluded from this guide; do not commit their contents.

### 5.1 Root files and configuration

| File | Purpose and viva explanation |
|---|---|
| [`README.md`](./README.md) | Entry-point documentation: prerequisites, environment setup, commands, API scope, error contract, deployment, and verification notes. It directs readers to this handbook. |
| [`package.json`](./package.json) | Frontend/server package manifest. Scripts include `dev`/`start` via `tsx server.ts`, `build` via Vite, `preview`, `clean`, and `lint` via `tsc --noEmit`. Dependencies include React, Vite, Express, Supabase JS, Tailwind, Google SDK removal from JS backend path, and UI packages. |
| [`package-lock.json`](./package-lock.json) | npm's resolved dependency graph and versions. It is generated by npm; edit the manifest and regenerate the lock through npm rather than hand-editing it. |
| [`tsconfig.json`](./tsconfig.json) | TypeScript compiler options: ES2022 target/libs, ES modules, bundler resolution, React JSX transform, Vite client types, isolated modules, path alias, and `noEmit`. `npm run lint` uses this for type-checking. |
| [`vite.config.ts`](./vite.config.ts) | Registers React and Tailwind Vite plugins, `@` alias, `/api` proxy to `FASTAPI_PROXY_TARGET` or local FastAPI, and existing optional HMR/watch behavior controlled by `DISABLE_HMR`. |
| [`server.ts`](./server.ts) | Express wrapper. Development mounts Vite middleware; production serves `dist/` and SPA fallback. Production `/api` returns a clear 502 configuration error because deployment must proxy API traffic to FastAPI. |
| [`index.html`](./index.html) | Vite HTML entry: viewport/safe-area settings, metadata, externally loaded fonts/Material Symbols, root `div`, and module entry `src/main.tsx`. |
| [`metadata.json`](./metadata.json) | AI Studio/project metadata, name/description, requested permissions, and declared server-side Gemini capability. This is not the runtime configuration for Supabase or FastAPI. |
| [`.gitignore`](./.gitignore) | Excludes dependencies, build output, local environment files, logs, Python virtualenv/caches, editor state, and other generated files. The root `.env.example` is currently deleted in this working tree; `backend/.env.example` is the active backend template. |
| [`.env.example`](./.env.example) | A tracked root template in repository history for frontend configuration; currently deleted in the local working tree. Do not copy real credentials into docs or source. Frontend uses public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. |

### 5.2 Frontend source files

| File | Responsibility |
|---|---|
| [`src/main.tsx`](./src/main.tsx) | Browser bootstrap: finds `#root`, mounts `<App />` with React `createRoot`, imports global CSS. |
| [`src/App.tsx`](./src/App.tsx) | Root app shell and top-level state. Wraps `MainApp` in `AuthProvider`; switches between loading, sign-in, demo, active workout, desktop cockpit, and five tab screens; manages profile and workout-completion modals. |
| [`src/types.ts`](./src/types.ts) | Shared frontend contracts: `ScreenTab`, `WorkoutSet`, `ExerciseItem`, `WorkoutSession`, meal types, `WeightRecord`, and coach message/telemetry shapes. |
| [`src/index.css`](./src/index.css) | Tailwind import and theme tokens for LiftIQ's dark/orange/lime palette, typography, safe-area utilities, hidden scrollbars and Material Symbols styling. |
| [`src/context/AuthContext.tsx`](./src/context/AuthContext.tsx) | React auth/profile context. Restores Supabase session, listens to auth state changes, exposes sign-in/up/out, reads/refreshes profile, and offers profile update. `useAuth()` enforces that consumers are inside `AuthProvider`. |
| [`src/lib/supabase.ts`](./src/lib/supabase.ts) | Constructs the browser Supabase client using public `VITE_` config, detects obvious placeholder/missing values, warns when unconfigured, and enables persisted sessions/refresh/deep-link detection. Placeholder client values support rendering the demo UI, not working database connectivity. |
| [`src/lib/aiApi.ts`](./src/lib/aiApi.ts) | Shared browser helper for POSTing to `/api/*`. Reads current Supabase session, attaches its access token when available, applies a 75-second browser timeout, parses structured API errors, and exposes the meal-estimate response type. The FastAPI milestone does not currently validate that token or use it to identify a user. |
| [`src/lib/workoutService.ts`](./src/lib/workoutService.ts) | Supabase operations: fetch exercises, create workout session/exercise rows, invoke `log_workout_set`, and finalize session metrics. The helper currently catches/logs some errors and may return generated IDs even if inserts fail; its RPC fallback does not compute PRs atomically. |
| [`src/data/mockData.ts`](./src/data/mockData.ts) | Demo fixtures for a Push Hypertrophy session, example meals and meal items, a short weight history, and legacy coach conversation messages. Components using these fixtures may display demo values in absence of live data. |
| [`src/components/AuthScreen.tsx`](./src/components/AuthScreen.tsx) | Email/password sign-in and registration form, name input for registration, confirmation-required messaging, resend-confirmation button, and offline/demo bypass notice. |
| [`src/components/Header.tsx`](./src/components/Header.tsx) | Fixed header with current tab title, brand image, 14-day sample streak, profile action, and responsive desktop/mobile cockpit toggle. |
| [`src/components/Navigation.tsx`](./src/components/Navigation.tsx) | Fixed bottom mobile navigation for Today, Workouts, Nutrition, Analytics, and Coach; delegates tab selection to the app shell. |
| [`src/components/TodayScreen.tsx`](./src/components/TodayScreen.tsx) | Daily dashboard and calorie summary; queries current day's `food_entries` for signed-in users. Hydration/readiness/streak/activity visuals are local demo presentation. |
| [`src/components/WorkoutsScreen.tsx`](./src/components/WorkoutsScreen.tsx) | Routine cards (static examples), Supabase exercise library loading, search and muscle filters, and workout-launch actions. Routine selection currently launches the same default workout. |
| [`src/components/ActiveWorkoutScreen.tsx`](./src/components/ActiveWorkoutScreen.tsx) | Active workout UI: set editing/completion, exercise picker, new sets/exercises, timers, vibration, e1RM/PR presentation, tonnage/duration summary, and attempted persistence via workout service. The UI state itself is in-memory, not an offline queue. |
| [`src/components/NutritionScreen.tsx`](./src/components/NutritionScreen.tsx) | Meal list, macro totals, estimate form, AI request through `aiApi`, save confirmation and `food_entries` insert, meal delete, and quick-log/modal presentation. Demo fixtures remain for other data/actions; a date ribbon exists but data fetch is for today's date. |
| [`src/components/AnalyticsScreen.tsx`](./src/components/AnalyticsScreen.tsx) | Weight fetch and daily upsert, weight stepper/conditions toggle, weight history list, metric/timeframe controls and analytics chart presentation. The chart/non-weight metrics remain largely hard-coded demo visuals. |
| [`src/components/CoachScreen.tsx`](./src/components/CoachScreen.tsx) | General coach conversation state, bounded input/history, calls `/api/coach` through `aiApi`, validates basic response shape, displays API errors, and explicitly labels plateau/overload UI as demo preview. |
| [`src/components/DesktopDashboard.tsx`](./src/components/DesktopDashboard.tsx) | Desktop cockpit layout and navigation controls. Static search, athlete, recovery, workload and activity elements are presentational and do not constitute a separate data/analytics implementation. |

### 5.3 Python backend files

| File | Responsibility |
|---|---|
| [`backend/requirements.txt`](./backend/requirements.txt) | Python dependencies and pinned versions: FastAPI, Uvicorn, Pydantic Settings, Google GenAI SDK, HTTPX and pytest. |
| [`backend/.env.example`](./backend/.env.example) | Safe template for backend settings: Gemini API key/model, timeout, allowed CORS origins. Actual local `.env` is ignored and must never be published. |
| [`backend/app/__init__.py`](./backend/app/__init__.py) | Marks `app` as a Python package for imports. |
| [`backend/app/main.py`](./backend/app/main.py) | FastAPI application factory `create_app`; loads settings/service, configures CORS, limits streamed POST body size to 128 KiB, normalizes validation/provider error responses, registers health and AI routers, and exports the default app. |
| [`backend/app/core/__init__.py`](./backend/app/core/__init__.py) | Package marker for shared backend configuration and error handling. |
| [`backend/app/core/config.py`](./backend/app/core/config.py) | Pydantic Settings model; reads backend `.env`, stores API key as `SecretStr`, requires an explicit model to make provider calls, bounds timeout to 1-120 seconds, and defines local CORS default. |
| [`backend/app/core/errors.py`](./backend/app/core/errors.py) | `ProviderError`: internal typed exception carrying safe public error code/message/status for the API exception handler. |
| [`backend/app/api/__init__.py`](./backend/app/api/__init__.py) | Package marker for API modules. |
| [`backend/app/api/routes/__init__.py`](./backend/app/api/routes/__init__.py) | Package marker for route modules. |
| [`backend/app/api/routes/health.py`](./backend/app/api/routes/health.py) | `GET /health`, a liveness endpoint returning `{"status":"ok"}`. |
| [`backend/app/api/routes/ai.py`](./backend/app/api/routes/ai.py) | `POST /api/estimate-meal` and `POST /api/coach`. FastAPI validates request/response models and routes calls to the app's AI service. |
| [`backend/app/schemas/__init__.py`](./backend/app/schemas/__init__.py) | Package marker for Pydantic API contracts. |
| [`backend/app/schemas/nutrition.py`](./backend/app/schemas/nutrition.py) | Strict shared contract (`extra="forbid"`), text/amount/calorie constraints, meal request, meal item and complete estimate response. |
| [`backend/app/schemas/coach.py`](./backend/app/schemas/coach.py) | Coach request, role-limited history message, and coach response contracts with length/count limits. |
| [`backend/app/services/__init__.py`](./backend/app/services/__init__.py) | Package marker for external-service adapters. |
| [`backend/app/services/gemini.py`](./backend/app/services/gemini.py) | Gemini async adapter. Builds provider calls with timeout and JSON schema, strips the schema field unsupported by Gemini while retaining local Pydantic checks, and maps provider/network/validation failures to safe `ProviderError`s. Meal and coach prompts explicitly treat user input/history as untrusted and do not claim access to account metrics. |
| [`backend/tests/test_api.py`](./backend/tests/test_api.py) | API tests for health, request validation, extra field rejection, body-size limit, missing configuration, successful SDK-shaped responses, malformed output, timeouts, rate limits and safe provider errors. SDK interactions are mocked; tests do not require a paid model request. |

### 5.4 Database and planning documents

| File | Responsibility |
|---|---|
| [`supabase/migrations/20261028_01_initial_schema.sql`](./supabase/migrations/20261028_01_initial_schema.sql) | Initial PostgreSQL schema, checks/foreign keys/indexes, RLS policies, signup profile trigger, and `log_workout_set` RPC. This is the operative database definition checked into the repository. |
| [`supabase/seed.sql`](./supabase/seed.sql) | Inserts 100 global exercise presets covering chest, back, legs, shoulders, arms, core and calves. `ON CONFLICT DO NOTHING` avoids some duplicate insert failures. |
| [`liftiq_architecture_implementation_plan.md`](./liftiq_architecture_implementation_plan.md) | Earlier proposed architecture and roadmap using Next.js, Serwist, TanStack Query, FastAPI/Python, Grok/xAI, and reporting/PDF. Treat as a historical target, not a description of current code. |
| [`liftiq_fastapi_implementation_plan.md`](./liftiq_fastapi_implementation_plan.md) | This file: current-state architecture, all project-owned source-file roles, implementation status, setup, data flows and viva handbook. |
| [`PROJECT_ARCHITECTURE_AND_STATUS.md`](./PROJECT_ARCHITECTURE_AND_STATUS.md) | Earlier assessment written before the FastAPI migration. It is superseded by this document; the current FastAPI implementation and tests should take precedence. |

### 5.5 AI Studio/reference assets

Files in `public/assets/aistudio/` are static copied/generated references, not source modules imported by the React app. Because files under `public/` are copied into the public build output, they may be web-accessible even when no component imports them.

| File(s) | Type and role |
|---|---|
| `Gemini_Generated_Image_pqvupipqvupipqvu_18eaa2ec.jpg` | Generated image asset. |
| `Image_1_22546507.png`, `Image_3_27f7a7fd.png`, `Image_5_05a7cce8.png`, `Image_7_2e093523.png`, `Image_9_fb758a84.png` | PNG design/reference images. |
| `Image_2_a550ae51.html`, `Image_4_4905e089.html`, `Image_6_df836275.html`, `Image_8_8daa30f8.html`, `Image_10_7e172a2b.html`, `Image_11_a550ae51.html` | Standalone HTML reference exports, not React routes/components. |
| `Image_12_0fe35dfa.markdown` | Markdown reference/export. |
| `liftiq_architecture_implementation_plan_d35b2e81.md` | Copied version of the older architecture plan. |

## 6. Frontend design and screen behavior

### 6.1 App state and navigation

The application uses component state and React context rather than a separate state-management library. `AuthProvider` owns auth/session/profile state. `MainApp` owns selected tab, demo bypass, active workout overlay, desktop mode and completion/profile modals. Individual screens own their temporary input, filters and display state.

The five `ScreenTab` values are a TypeScript string union: `today`, `workouts`, `nutrition`, `analytics`, `coach`. The app uses conditional rendering rather than a URL router; switching tabs changes local component state.

### 6.2 Responsive visual system

The UI uses a dark "Kinetic Obsidian" palette with orange primary accents, lime secondary accents, cyan telemetry, Space Grotesk headings and Plus Jakarta Sans body text. Tailwind utility classes compose most screen layouts; `src/index.css` defines theme tokens and safe-area helpers. `index.html` requests fonts and Material Symbols from Google Fonts.

The UI is mobile-first and includes a bottom navigation bar, sticky top header, safe-area padding and a desktop cockpit switch. A responsive interface is not automatically an installable/offline PWA: this repository does not currently configure a web manifest or service worker.

### 6.3 Demo mode versus live behavior

Demo fixtures are useful for visual development and presentations, but they must be identified honestly:

- `INITIAL_WORKOUT_SESSION` is a front-end fixture, not a workout template read from the database.
- `INITIAL_MEALS`, `INITIAL_WEIGHT_HISTORY`, and `INITIAL_COACH_MESSAGES` are local fixtures.
- Dashboard streak/readiness/hydration, desktop telemetry, and many analytics chart labels are sample UI.
- The Coach feature now starts with an empty chat and clearly states it has no verified telemetry.
- Nutrition displays an advisory notice, asks for confirmation before writing an estimate, and labels unsaved estimates.
- A real database row should not be claimed merely because a button changed local React state.

## 7. Backend API reference

The FastAPI application is created by `create_app()` in `backend/app/main.py`. The default ASGI object is `app`, so the documented Uvicorn target is `app.main:app` with `--app-dir backend`.

### 7.1 Endpoints

| Method and path | Request | Successful response | Purpose |
|---|---|---|---|
| `GET /health` | None | `{"status":"ok"}` | Liveness probe. |
| `POST /api/estimate-meal` | `{"description":"..."}` | `MealEstimate` JSON | Produces an advisory meal-calorie/macronutrient estimate and one or more item estimates. |
| `POST /api/coach` | `{"message":"...", "history":[...]}` | `{"reply":"...", "recommendations":[...]}` | Returns general fitness guidance. It is not personalized using Supabase data. |
| `GET /docs` | None | FastAPI Swagger UI | Interactive API schema/docs in local development. |

### 7.2 Input/output limits

- POST bodies are limited to **131,072 bytes (128 KiB)** by middleware; larger bodies return 413.
- Meal description and coach message must be non-empty after trimming and no longer than 2,000 characters.
- Unknown request fields are forbidden by the shared Pydantic contract.
- Coach history allows at most 20 messages, and roles are restricted to `user` or `assistant`.
- Meal estimate response values are bounded and reject NaN/infinity; item count is 1-30.
- Coach reply is limited to 4,000 characters and recommendations to five.
- FastAPI validates provider output against the same response models before serializing it.

### 7.3 Error contract

Errors use a stable shape: `{"error":{"code":"...","message":"..."}}`.

| HTTP status | Example code | Meaning |
|---|---|---|
| 413 | `body_too_large` | Request body exceeds the middleware limit. |
| 422 | `invalid_request` | Request does not satisfy the endpoint contract. |
| 429 | `provider_rate_limited` | Gemini reported a provider limit. |
| 502 | `invalid_provider_response` | Provider returned invalid or schema-incompatible content. |
| 503 | `provider_not_configured`, `provider_unavailable` | Missing backend model/key configuration or provider is unavailable. |
| 504 | `provider_timeout` | Provider request exceeded the configured time limit. |

The implementation does not return raw exception text or fabricate success data when Gemini fails. Logs record safe failure metadata rather than prompts or credentials.

## 8. AI request flow and validation

### 8.1 Meal estimate

```mermaid
sequenceDiagram
    actor Athlete
    participant UI as NutritionScreen
    participant Helper as src/lib/aiApi.ts
    participant Proxy as Vite /api proxy
    participant API as FastAPI route
    participant Model as GeminiService
    participant DB as Supabase food_entries

    Athlete->>UI: Enter meal description
    UI->>Helper: aiRequest("estimate-meal", description)
    Helper->>Proxy: POST /api/estimate-meal (+ session token if present)
    Proxy->>API: Forward to FastAPI
    API->>API: Validate MealRequest with Pydantic
    API->>Model: Generate structured MealEstimate
    Model->>Model: Validate generated JSON locally
    Model-->>API: Validated estimate
    API-->>UI: Estimate JSON
    UI->>Athlete: Show estimate and ask whether to save
    opt Athlete confirms and is signed in
        UI->>DB: Insert one food_entries row
        DB-->>UI: Saved entry or explicit save error
    end
```

### 8.2 Coach request

The Coach screen retains conversation messages in React state and sends recent history with the current message. FastAPI validates message and history, calls Gemini using a general-coach system instruction, validates `CoachResponse`, and returns it. The model is explicitly told it has no verified profile/workout/telemetry, must not invent metrics, must not claim routine updates, and must treat history/message as untrusted data rather than instructions.

The frontend helper currently attaches a Supabase access token if available, but this milestone's backend does not validate or consume it. A bearer header is not authentication unless the API verifies it and derives identity from verified claims. Therefore, do not send private account context to these endpoints or describe the coach as user-personalized.

### 8.3 Gemini integration details

`GeminiService` is a provider adapter: routes do not directly depend on SDK calls. It checks for a configured secret and model, sets SDK and asyncio timeouts, requests JSON output with a schema, validates the JSON with Pydantic, and maps expected failures to safe API errors. `provider_schema()` removes `additionalProperties` because the provider's schema dialect does not accept that field; local Pydantic validation still forbids extra output fields.

## 9. Database design and security

### 9.1 Entity relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "has profile"
    AUTH_USERS ||--o{ EXERCISES : "owns custom exercises"
    AUTH_USERS ||--o{ WORKOUT_SESSIONS : "records"
    WORKOUT_SESSIONS ||--o{ WORKOUT_EXERCISES : "contains"
    EXERCISES ||--o{ WORKOUT_EXERCISES : "performed as"
    WORKOUT_EXERCISES ||--o{ WORKOUT_SETS : "contains"
    AUTH_USERS ||--o{ WORKOUT_EXERCISES : "owns"
    AUTH_USERS ||--o{ WORKOUT_SETS : "owns"
    AUTH_USERS ||--o{ FOOD_ENTRIES : "logs"
    AUTH_USERS ||--o{ WEIGHT_ENTRIES : "records"
    AUTH_USERS ||--o{ REPORTS : "can view"
```

The migration defines **eight application tables**. `auth.users` belongs to Supabase Auth and is referenced, not created by this project migration.

| Table | Main data | Relationships/constraints |
|---|---|---|
| `profiles` | Name, sex, birth date, height, activity level, unit and body/food goals. | Primary key `user_id` references `auth.users(id)`; trigger creates a minimal row on signup. |
| `exercises` | Name, muscle group, equipment, movement, target muscle, description, archive flag. | `user_id IS NULL` identifies global presets; non-null user identifies custom exercise owner; case-insensitive partial unique indexes. |
| `workout_sessions` | Workout name, start/end time, duration, target RPE, tonnage, notes. | Belongs to one auth user; child of session is `workout_exercises`. |
| `workout_exercises` | Ordered exercises performed in a session. | References session, owner and existing exercise row. |
| `workout_sets` | Set number, load (kg), reps, RIR, warm-up, PR flags, completion timestamp. | References workout exercise and owner; database checks validate ranges. |
| `food_entries` | Date, meal category, food name, calories/macros and source. | Belongs to one auth user; numeric macros constrained non-negative. |
| `weight_entries` | Measurement date, kg, note. | Belongs to one auth user; one measurement per user/day, weight restricted to 20-400 kg. |
| `reports` | Weekly/monthly date range, JSON metrics and optional AI summary. | Belongs to one auth user; select-only user RLS policy is present; report generation is not implemented. |

### 9.2 RLS and access model

RLS (Row Level Security) is enabled on all eight application tables. User-owned table policies compare `user_id` with `auth.uid()`, so the database checks ownership on reads/writes. Exercise reads allow global rows (`user_id IS NULL`) plus the current user's custom rows; insert/update/delete policies only allow the owner to mutate custom exercises. Reports have a select policy so users can view their own rows; there is no report-generation service in this repository.

RLS is enforced by PostgreSQL for browser Supabase calls. The browser uses the public anon key and authenticated session; the anon key is not a service-role secret. The backend currently has **no Supabase service key and no database connection**.

### 9.3 Signup trigger

`handle_new_user()` runs after a row is inserted into `auth.users`. It inserts a profile using the user's signup metadata name, email prefix or `"Athlete"`, and does nothing if the profile already exists. This allows the app to fetch a profile immediately after successful signup.

### 9.4 Seed data and migration notes

`supabase/seed.sql` inserts 100 preset exercises. Apply the migration before seed data because exercise rows reference the table created in the migration. The migration uses `IF NOT EXISTS` for tables/indexes and recreates the signup trigger, but this repository does not include a Supabase CLI `config.toml`, deployment workflow or CI migration script.

The plan's earlier SQL excerpt describes fields/tables that do not exactly match the actual migration. For exams and implementation discussions, refer to the committed SQL migration as the database source of truth.

## 10. Workout and PR data flow

### 10.1 Intended persisted workflow

```mermaid
sequenceDiagram
    actor Athlete
    participant Screen as ActiveWorkoutScreen
    participant Service as workoutService.ts
    participant DB as Supabase PostgreSQL
    Athlete->>Screen: Start workout
    Screen->>Service: Create workout_sessions row
    loop Each exercise
        Screen->>Service: Create workout_exercises row
    end
    Athlete->>Screen: Complete set
    Screen->>Screen: Update local UI and start rest countdown
    Screen->>Service: Call log_workout_set RPC with set UUID
    Service->>DB: Verify owner/parent, compare previous bests, upsert set
    DB-->>Screen: e1RM and PR flags
    Athlete->>Screen: Finish workout
    Screen->>Service: Update end time, duration, tonnage, notes
```

### 10.2 Epley formula

The RPC uses the Epley estimate:

```text
e1RM = weight_kg * (1 + reps / 30)
```

Example: a 100 kg set for 5 reps gives `100 * (1 + 5/30) = 116.67 kg` estimated 1RM (rounded to two decimals). This is an estimate, not a directly performed one-rep maximum.

The RPC excludes warm-up sets, compares the submitted set against prior non-warm-up sets for that exercise and user, and returns separate flags for top weight and e1RM. UUIDs permit client-generated identifiers and conflict upsert, which can support retry/idempotency when the same set ID is reused.

### 10.3 Current integration limitations

- The default UI workout is loaded from `INITIAL_WORKOUT_SESSION`; its example exercises do not contain real `dbExerciseId` values.
- During initialization, the workout screen may generate random exercise UUIDs for these entries and insert them as `exercise_id` foreign keys. A random UUID is not a valid seeded exercise row, so the insert may fail.
- Workout service functions log and suppress several persistence errors, and still return the generated IDs. Later set logging may then reference a parent row that does not exist.
- The RPC helper attempts a direct set upsert if the RPC fails. That fallback cannot provide the same atomic PR calculation but can make a failed RPC look like a successful non-PR result.
- Set completion is optimistic React state. There is no IndexedDB write-ahead queue, retry queue, conflict-resolution UI or offline replay.
- The rest timer decrements via intervals; it does not reconcile against an absolute deadline after mobile background suspension.

Consequently, describe the workout feature as **implemented UI with partial Supabase persistence**, not as a verified reliable/offline workout engine.

## 11. Implementation status and remaining work

The previous plan envisioned Next.js/Serwist/TanStack Query, FastAPI/Python, and Grok/xAI. The codebase now uses React/Vite and FastAPI/Gemini. The FastAPI service is a real implementation, but it is the **AI API layer only**; it is not the older plan's full compute/reporting/backend design.

### 11.1 Current milestone status

| Milestone/feature | Status | Evidence / remaining work |
|---|---|---|
| React/Vite SPA and Express host | Implemented | Root scripts build/type-check; Express mounts Vite in development and serves `dist/` in production. |
| FastAPI baseline (Milestone A) | Implemented | Health, coach, estimate routes; Pydantic contracts; Gemini SDK adapter; body limit, CORS and structured errors; tests. |
| Supabase Auth and initial profile | Partial | Signup/login/session/profile context and SQL trigger exist; needs live project round-trip validation and full profile onboarding/account deletion. |
| Supabase database/RLS/RPC | Schema implemented | Eight tables, policies, trigger, seed and PR RPC exist; migration application and deployed policy behavior need independent verification. |
| Exercise catalog | Partial | 100 seed presets and list/search/filter exist; custom exercise management and persisted routines/templates remain. |
| Workout logging | Partial / high priority | UI and database contracts exist; initial exercise mapping and swallowed write errors make end-to-end reliability incomplete. |
| Nutrition logging | Partial | AI estimate, confirm-to-save and some read/delete paths exist; manual CRUD and real selected-date behavior remain. |
| Weight tracking | Partial | Read and upsert exist; moving average/timeframe/chart calculations and save error UX need completion. |
| AI plan generation | Not implemented | No BMR/TDEE calculation module or persisted nutrition-plan generation. |
| Analytics/reports/PDF | Not implemented | Report table exists, but no real aggregates, report endpoints/UI, or PDF service. |
| Personalized coach | Not implemented | Current API is stateless general advice; JWT validation and authorized retrieval of relevant user data are future work. |
| PWA/offline support | Not implemented | No manifest, service worker, IndexedDB queue, replay, or physical-device offline validation. |
| Production hardening | Partial | CORS/body/output constraints and error mapping exist; add API identity/rate limits, production routing and live integration checks. |

### 11.2 Recommended next work, in order

1. **Make workout persistence trustworthy:** map fixture exercises to database IDs or load the chosen template from the database; make data helpers return explicit success/errors; remove the PR-bypassing fallback; test the whole session/exercise/set flow with an authenticated Supabase project.
2. **Verify Supabase setup:** apply the migration/seed in a controlled project, test RLS with two users, verify the trigger and RPC, and document rollback/deployment. Never expose a service-role key to the browser.
3. **Complete CRUD and remove misleading demo data:** implement real manual food operations and selected-date loading, make weight logging errors visible, calculate actual rolling averages, and clearly mark remaining static widgets.
4. **Add API authentication and abuse protection before personalization or public paid use:** verify Supabase JWT signatures/claims and derive user identity server-side; add appropriate rate limits. CORS alone is not authorization.
5. **Implement analytics and reports:** aggregate validated records, persist report JSON, expose ownership-safe endpoints, and add PDF export if still required.
6. **Build offline behavior only after persistence contracts are stable:** persist operation UUIDs and mutation payloads, replay safely after auth refresh, show pending/failed sync status, and test airplane-mode/reconnect scenarios.
7. **Add PWA support and production release checks:** manifest, service worker caching policy, installability, safe-area/mobile browser testing, and production reverse-proxy/HTTPS configuration.
8. **Improve frontend performance and quality:** add component/route splitting for the main bundle, establish UI/integration tests, and resolve the current >500 kB Vite chunk warning.

## 12. Setup, run, and verify

### 12.1 Prerequisites

- Node.js and npm for the frontend/Express host.
- Python 3.11+ as stated in README (the current environment has Python 3.14).
- A Supabase project for real authentication and database features.
- A Google Gemini API key and a model available to that Google project for AI routes.

### 12.2 Local setup

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```

Configure backend values in `backend/.env` and frontend public Supabase configuration in the root frontend `.env`. Keep real keys out of Git and out of `VITE_` variables unless the value is specifically intended to be public.

### 12.3 Run the services

Start FastAPI in one terminal, from the repository root:

```sh
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Start the frontend and Express/Vite host in another terminal:

```sh
npm run dev
```

Open `http://localhost:3000`. FastAPI docs are at `http://127.0.0.1:8000/docs`; liveness is `http://127.0.0.1:8000/health`. Vite proxies `/api` to FastAPI; use `FASTAPI_PROXY_TARGET` to override the local API address.

### 12.4 Checks

Run backend tests from the backend directory so Python can import the `app` package:

```sh
cd backend
.venv/bin/python -m pytest -q
```

Run frontend validation from repository root:

```sh
npm run lint
npm run build
```

The checked state on 30 October 2026 produced **23 backend tests passed**, and frontend type-check/build passed. Vite warns that the main minified JS chunk is about 877 kB, above its 500 kB advisory threshold. Backend test collection from the repository root without changing into `backend/` fails to import `app`; use the documented working directory.

These checks do not prove that a live Supabase project is configured, migrations are deployed, an API credential is usable, or authenticated database operations work in production.

## 13. Viva preparation

### 13.1 Project explanation (about 2 minutes)

> LiftIQ is a mobile-first fitness tracking application focused on strength training and nutrition. The frontend is a React 19 and TypeScript single-page application built with Vite. Its screens cover the daily overview, exercise/workout logging, nutrition, analytics and coaching. Supabase provides email authentication and PostgreSQL storage, with Row Level Security protecting user-owned records. The browser communicates directly with Supabase for app data. For AI requests, it calls a separate FastAPI service rather than exposing the Gemini key in frontend code. FastAPI validates the input with Pydantic, calls Gemini through a backend service adapter, validates the model's JSON output, and returns a controlled response or an explicit error. The database migration defines profiles, exercises, workout sessions/exercises/sets, food entries, weight entries and reports. The workout-set RPC computes Epley estimated one-rep max and PR flags. At this stage, the AI API and base UI are implemented, but parts of the dashboard remain mock data, workout persistence needs reliability work, and offline PWA, personalized coaching, analytics reports and PDF export are future work.

### 13.2 Frequently asked questions and ready answers

**1. What problem does LiftIQ solve?**  
It brings workout logging, nutrition tracking, body-weight tracking and coaching into one fitness-focused interface. The current implementation is a prototype of that workflow; not every displayed metric is live data yet.

**2. Why is the app called mobile-first?**  
The layout uses a mobile navigation bar, responsive widths, touch-sized controls and safe-area CSS for devices with notches/home indicators. This describes layout priorities, not PWA installability or offline capability.

**3. What is the current technology stack?**  
React 19, TypeScript, Vite, Tailwind CSS, Express as the SPA host, FastAPI/Uvicorn as a separate API, Gemini through Google's Python SDK, and Supabase Auth/PostgreSQL.

**4. What is the role of Vite?**  
Vite runs the frontend development toolchain, transforms TypeScript/JSX/CSS, serves the SPA during development, proxies `/api`, and builds static production assets.

**5. Why does the repository contain Express if FastAPI exists?**  
Express is the current wrapper for serving Vite during development and serving the built frontend in production. FastAPI is the separate AI API. Production must route `/api` to FastAPI; Express deliberately does not implement AI routes anymore.

**6. How does a user register?**  
The React auth screen calls Supabase Auth sign-up. A PostgreSQL trigger inserts a minimal `profiles` row using signup metadata/email. The auth context then stores the session and fetches that user's profile.

**7. What is Supabase RLS?**  
Row Level Security is a PostgreSQL mechanism that applies policies per row. LiftIQ policies compare a row's `user_id` with `auth.uid()` so an authenticated user can only read or modify their own data (with global exercises as a deliberate read exception).

**8. Is the Supabase anon key a secret?**  
It is a public client key and may be present in browser configuration. Security must come from RLS and safe policies. A Supabase service-role key is privileged and must never be shipped to the browser; this backend does not currently use one.

**9. What tables are in the schema?**  
Eight app tables: profiles, exercises, workout_sessions, workout_exercises, workout_sets, food_entries, weight_entries and reports. Supabase's `auth.users` is a platform table referenced by these tables, not one created by the LiftIQ migration.

**10. How is workout data organized?**  
A user owns a workout session. The session contains ordered workout-exercise rows. Each workout-exercise row identifies an exercise from the catalog and has workout-set rows containing weight, reps, RIR, warm-up/PR flags and completion time.

**11. What is RIR?**  
Reps in reserve is an estimate of how many additional repetitions the athlete could have completed at the end of a set. It is stored as an integer constrained to 0-10 by the schema.

**12. What is RPE?**  
Rate of perceived exertion is a subjective effort scale. The workout session stores a target RPE; it is not the same field as per-set RIR.

**13. How is e1RM calculated?**  
The RPC uses Epley's equation: `weight * (1 + reps / 30)`. For 100 kg and 5 reps, it estimates 116.67 kg. It is a mathematical estimate and not a test of a true one-rep maximum.

**14. Why use a PostgreSQL RPC for set logging?**  
It places ownership/parent checks, prior-record reads, PR calculation and set upsert in one database-side operation. This reduces client/server round trips and is intended to keep PR evaluation consistent. The current client integration still needs fixes before that guarantee can be claimed end-to-end.

**15. What is the difference between a weight PR and an e1RM PR?**  
A weight PR is a heavier load than the prior best working set for that exercise. An e1RM PR is a higher estimated maximum, which can improve through more reps at a lighter load. Warm-up sets are excluded by the RPC.

**16. Why are UUIDs used?**  
UUIDs provide globally unique row identifiers and allow the client to create IDs before a server write. Reusing an operation's UUID can support safe upsert/retry patterns, although the current app does not yet have a durable offline queue.

**17. How does AI meal estimation work?**  
The UI posts a description to FastAPI. Pydantic validates it, FastAPI calls the Gemini adapter, Gemini is asked for structured JSON, Pydantic validates the generated response, then the UI shows the result. A signed-in user can confirm saving it as one food-entry row.

**18. Why put Gemini in FastAPI rather than the browser?**  
The provider credential must remain private. A server-side service also centralizes request validation, timeouts, structured output validation, error mapping, and future access controls.

**19. Does the coach know the user's workouts or body measurements?**  
No. The current coach endpoint is stateless and general-purpose. It does not verify the bearer token or read Supabase data. The interface explicitly says it has no verified account telemetry.

**20. What does Pydantic do here?**  
It defines request/response schemas and enforces types, lengths, numeric bounds, list sizes, and rejection of unknown fields. It also validates the model's returned JSON locally.

**21. Why is model output validation important?**  
AI output is external/untrusted and may be malformed or incomplete. Validation prevents invalid shapes/numbers from silently entering the UI or database and allows the API to return a controlled error.

**22. What happens when Gemini is unavailable?**  
The API returns a structured error such as 503 unavailable, 504 timeout, 429 rate-limited, or 502 invalid response. It does not present a fabricated successful estimate or coach answer.

**23. Is CORS an authentication mechanism?**  
No. CORS controls which browser origins may read responses. It does not prove a user's identity and can be bypassed by non-browser clients. The API needs JWT verification and rate limits before user-specific or public paid production use.

**24. Is the app an offline-first PWA?**  
Not yet. It has responsive/mobile styling, but no manifest/service worker/IndexedDB queue or queued-workout replay. Completed-set state is currently in memory.

**25. Which data is currently persisted?**  
Supabase-backed code exists for auth/profile, exercise reads, workout session/exercise/set operations, food entries and weight entries. However, the workout foreign-key mapping and swallowed errors must be fixed and live-tested; do not claim all these flows are already reliable in deployment.

**26. How does the project handle invalid input?**  
FastAPI's Pydantic models reject invalid field shapes and values with a standard 422 envelope. Requests over 128 KiB receive 413. Provider failures receive mapped safe errors without returning private provider details.

**27. How do you test the backend without spending on Gemini?**  
The pytest suite replaces the Gemini SDK call with mocks. It tests success-shaped responses, validation, configuration failures, size limits, timeouts, invalid output and provider errors without calling a paid external model.

**28. What is currently incomplete?**  
Reliable full workout persistence, custom exercises/routine CRUD, complete nutrition and weight workflows, true analytics, reports/PDF export, authenticated user-context coaching, rate limiting, offline queueing, PWA installability and mobile-device release testing.

**29. What is the most important next fix?**  
Repair and integration-test workout persistence: default workout exercises must map to existing exercise IDs, service methods must surface failures, and the RPC fallback must not make a failed atomic PR operation look successful.

**30. What was the biggest architectural choice?**  
Separating browser-facing UI/data access from AI provider calls. Supabase handles auth and row-level data permissions; FastAPI protects the Gemini secret and enforces strict API contracts.

### 13.3 Viva demonstration order

1. Show the sign-in/register view and explain Supabase Auth (use a configured test account).
2. Show Today, then identify which metrics are real versus sample UI.
3. Browse the exercise library and explain the seed-backed exercise catalog/search.
4. Start an active workout, demonstrate set input/rest timer, and explain what is currently persisted versus held in React state.
5. Enter a sample meal description; explain the FastAPI proxy, Gemini, structured output validation, and save confirmation.
6. Show Coach and explicitly state that advice is general, not based on private telemetry.
7. Explain the ER diagram, RLS ownership policies and PR RPC.
8. Finish with known limitations and the next implementation milestone. A candid, accurate limitation statement is stronger than claiming non-existent offline or analytics features.

### 13.4 Claims to avoid in the viva

Do not say that the app currently has:

- offline-first workout queueing or verified PWA installation;
- automatic background rest-timer recovery;
- a production-ready workout save/PR pipeline;
- AI-generated diet plans calculated from BMR/TDEE;
- user-personalized coaching or actual fatigue telemetry;
- real dashboards for body fat, readiness, tonnage, caloric balance or 1RM trends;
- automatic PDF reports or report generation;
- JWT-protected FastAPI routes or per-user API quotas.

These are roadmap items or visual examples, not current verified capabilities.

## 14. Known limitations and careful claims

1. **FastAPI is an AI API, not the full planned analytics backend.** It does not connect to Supabase, use a service-role key, create reports or personalize advice.
2. **AI requests are public/stateless in this milestone.** The frontend may send a token, but the backend does not validate it. Add server-side JWT verification and rate limiting before exposing paid calls broadly.
3. **Workout persistence needs repair.** Default fixture exercises lack database exercise IDs; helper methods can suppress failures and continue with generated UUIDs.
4. **The UI mixes real and mock data.** Several visible readiness/analytics/chart/routine values are hard-coded; distinguish data origin in demos and future UX.
5. **No offline/PWA guarantees exist.** Responsive CSS and `viewport-fit=cover` do not implement service-worker caching or a durable offline mutation queue.
6. **The actual SQL migration is the source of truth.** The older architecture document's schema excerpts and table counts do not exactly match it.
7. **Production routing requires deployment configuration.** Express serves the frontend; a reverse proxy must route `/api/*` to Uvicorn/FastAPI.
8. **Build-size warning:** Vite reports a main JavaScript chunk around 877 kB (minified, before gzip around 225 kB); code splitting is a future optimization.
9. **External integrations require manual verification.** Mock tests do not prove live Supabase RLS, real auth, deployed migration status, Gemini quota, or production proxy/CORS settings.
