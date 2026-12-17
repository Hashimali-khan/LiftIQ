# Superseded: LiftIQ Architecture and Status Assessment

> This assessment was written before the FastAPI/Gemini backend was added and no longer reflects the current repository. Use [`liftiq_fastapi_implementation_plan.md`](./liftiq_fastapi_implementation_plan.md) for the current stack, file-by-file guide, implementation status, data flows, setup instructions, and viva handbook.

The assessment below is retained as a historical snapshot only.

**Assessment date:** 30 October 2026  
**Scope:** Repository implementation compared with [`liftiq_architecture_implementation_plan.md`](./liftiq_architecture_implementation_plan.md).  
**Status labels:** **Implemented** means there is working code in this repository; **Partial** means a real path exists but important parts remain mocked, incomplete, or inconsistent; **Not implemented** means the plan describes it but the repository does not contain it.

## 1. Executive summary

LiftIQ is currently a React single-page fitness dashboard with an Express host/API, Vite-based development and production builds, Supabase email authentication and PostgreSQL persistence for a subset of user data, and two server-side Gemini-backed endpoints. The UI presents five product areas: Today, Workouts, Nutrition, Analytics, and Coach. Some user actions are backed by Supabase, but most screen content and several metrics still come from hard-coded demo state.

The codebase is **not yet the architecture described by the plan**. The plan calls for Next.js, TanStack Query, IndexedDB/offline mutation replay, Serwist PWA support, FastAPI/Python, Grok/xAI, and reporting/PDF services. The repository instead contains React 19 + Vite, Express + TypeScript, Supabase JS, and Google Gemini. There is no service worker, manifest, IndexedDB queue, FastAPI application, Grok client, report generator, or PDF export in the source tree.

The database foundation is comparatively mature: one Supabase migration defines eight application tables, ownership-oriented RLS policies, a new-user profile trigger, indexes, and a set-logging RPC that computes Epley estimated 1RM and PR flags. However, the workout screen's seeded/default exercises are not consistently linked to real exercise IDs, service helpers often log and suppress persistence errors, and the RPC helper falls back to a direct upsert. These gaps mean that the intended end-to-end workout persistence and PR guarantees are not yet reliable.

**Bottom line:** this is a substantial interactive prototype with authentication and some database integrations, not yet a production-ready offline-first fitness platform. The strongest next steps are to stabilize the existing React/Express/Supabase architecture before any stack migration: make workout persistence deterministic, make data screens report errors instead of silently showing demo values, validate and secure API routes, and decide whether the target architecture in the plan is still the desired stack.

## 2. System architecture

### 2.1 Architecture as implemented

```mermaid
flowchart LR
    Browser["Browser / mobile browser<br/>React 19 SPA"]
    Vite["Vite<br/>dev middleware / production build"]
    Express["Express server<br/>static SPA hosting + JSON APIs"]
    SupabaseAuth["Supabase Auth"]
    PostgREST["Supabase PostgREST / PostgreSQL<br/>RLS + SQL RPC"]
    Gemini["Google Gemini API<br/>server-side SDK"]

    Browser -->|"HTML / JS / CSS"| Vite
    Browser -->|"email auth, profile, exercise,<br/>workout, food, weight calls"| SupabaseAuth
    Browser -->|"direct supabase-js queries / RPC"| PostgREST
    Browser -->|"/api/coach, /api/estimate-meal"| Express
    Express -->|"Gemini requests when configured"| Gemini
    Express -->|"heuristic canned responses when Gemini unavailable/fails"| Browser
    Vite -->|"development SPA middleware"| Express
    Express -->|"production static dist + SPA fallback"| Browser
```

In development, `tsx server.ts` starts Express and mounts Vite in middleware mode. In production, the same Express server serves `dist/` and falls back to `index.html` for SPA routes. Supabase is accessed directly from the browser using `@supabase/supabase-js`; the Express API is used for coach and meal estimation. The API handlers do not currently verify a Supabase JWT or load personal records from Supabase.

### 2.2 Target architecture in the plan

```mermaid
flowchart LR
    PWA["Next.js App Router PWA<br/>TanStack Query + Serwist"]
    Queue["IndexedDB mutation queue"]
    Supabase["Supabase Auth + PostgreSQL<br/>RLS + RPC"]
    FastAPI["FastAPI compute/report service<br/>JWT validation"]
    Grok["xAI Grok API"]
    PDF["Weekly/monthly report + PDF"]

    PWA -->|"direct authenticated data access"| Supabase
    PWA --> Queue
    Queue -->|"replay after reconnect"| Supabase
    PWA -->|"JWT-authenticated AI/report calls"| FastAPI
    FastAPI --> Grok
    FastAPI --> Supabase
    FastAPI --> PDF
```

This is a **planned** design, not an accurate picture of the current application. In particular, the plan's central promise of offline set queueing and replay is not implemented.

### 2.3 Runtime entry points and important files

| Area | Main files | Responsibility |
|---|---|---|
| Browser bootstrap | [`src/main.tsx`](./src/main.tsx), [`index.html`](./index.html) | Mounts React and global styles; supplies HTML metadata and external fonts/icons. |
| App shell and navigation | [`src/App.tsx`](./src/App.tsx), `src/components/Header.tsx`, `src/components/Navigation.tsx`, `src/components/DesktopDashboard.tsx` | Wraps app in auth context, selects screens, handles demo bypass, workout overlay, profile modal, and desktop/mobile dashboard mode. |
| Authentication | [`src/context/AuthContext.tsx`](./src/context/AuthContext.tsx), `src/components/AuthScreen.tsx` | Supabase session lifecycle, email/password sign-in/up/out, profile fetch/update, email confirmation UI. |
| Supabase client | [`src/lib/supabase.ts`](./src/lib/supabase.ts) | Browser Supabase client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. |
| Workout data access | [`src/lib/workoutService.ts`](./src/lib/workoutService.ts), `src/components/ActiveWorkoutScreen.tsx`, `src/components/WorkoutsScreen.tsx` | Exercise reads, session/exercise/set writes, PR RPC call, in-memory active session UI. |
| Food and weight | `src/components/NutritionScreen.tsx`, `src/components/AnalyticsScreen.tsx`, `src/components/TodayScreen.tsx` | Reads/writes a subset of food and weight data; combines persisted values with demo defaults. |
| AI API and web host | [`server.ts`](./server.ts) | Express APIs for coach and meal estimate; serves Vite in development and `dist/` in production. |
| Database | [`supabase/migrations/20261028_01_initial_schema.sql`](./supabase/migrations/20261028_01_initial_schema.sql), [`supabase/seed.sql`](./supabase/seed.sql) | Schema, RLS, onboarding trigger, RPC, indexes, and preset exercise data. |
| Types and demo data | [`src/types.ts`](./src/types.ts), [`src/data/mockData.ts`](./src/data/mockData.ts) | UI-facing TypeScript data contracts and preloaded workouts, meals, weight history, and coach messages. |

`public/assets/aistudio/` contains generated/reference assets, including a second copy of the implementation plan; it is not the active application source.

## 3. Technology stack

| Layer | In repository | Plan target | Assessment |
|---|---|---|---|
| UI framework | React 19, TypeScript, Vite 8 | Next.js 15+ App Router | React SPA is implemented; no Next.js dependency or app router. |
| Styling | Tailwind CSS 4 Vite plugin, custom CSS variables, inline utility classes | Tailwind + shadcn/ui | Tailwind is used; shadcn/ui is not present. |
| Icons / animation | `lucide-react`, Material Symbols via Google Fonts, `motion` dependency | shadcn/ui component system | Icons/fonts and CSS transitions are used; no component library setup identified. |
| Web/API server | Express 4 + `tsx`; Vite middleware locally, static build in production | FastAPI or Edge Functions for compute | Express is implemented and also hosts the SPA. |
| Database/auth | Supabase JS 2, Supabase PostgreSQL/Auth | Supabase with RLS and RPC | Direct client integration and migration are present; environment must be configured. |
| AI | Google `@google/genai`, `GEMINI_API_KEY`, Gemini model string `gemini-3.8-flash` | OpenAI-compatible client to xAI Grok | Gemini coach/meal routes are implemented with heuristic fallback; no Grok/Python services. |
| Offline/PWA | No service-worker, manifest, Serwist, IndexedDB, or TanStack Query dependency found | Serwist + TanStack Query + IndexedDB | Not implemented. |
| Reports/PDF | No report-generation or PDF library/service found | FastAPI analytics + ReportLab/WeasyPrint | Not implemented. |
| Build/checks | Vite build; `tsc --noEmit` via `npm run lint` | Next.js build and PWA audit | TypeScript check/build pass; no test script/framework is configured in `package.json`. |

## 4. Application structure and user-facing behavior

The app's top-level component is `App`, which provides `AuthProvider` and renders `MainApp`. When Supabase session loading finishes, unauthenticated users see the auth screen unless they choose the demo bypass. Authenticated users and demo users can navigate the same five-screen shell.

| Screen / module | What the source currently does | Data status |
|---|---|---|
| **Today** | Greeting/profile name, readiness/streak/rings, hydration control, calorie summary, navigation actions. It queries today's food entries for calories when signed in. | Calorie query can be real; readiness, streak, rings, hydration, and defaults are demo values/state. Hydration is not persisted. |
| **Workouts** | Displays four hard-coded routine cards and searches/filters Supabase exercise presets. Buttons launch the same predefined workout session. | Exercise catalog can be real if database is configured and seeded. Routines are static; no routine CRUD or selection-to-template mapping. |
| **Active workout** | In-memory session UI, editable/completable sets, add exercise/set controls, elapsed/rest timers, vibration, completion stats and PR banner. It attempts to create a DB session and persist sets for authenticated users. | Session and set writes are attempted; default session-to-exercise mapping is inconsistent (see §6). UI state is not an offline queue and is lost on reload/navigation. Heart rate is simulated. |
| **Nutrition** | Shows meals/macros, supports a natural-language estimate call, can insert the returned meal and delete a saved entry. | Initial meals and some modal/quick-log presentation are demo state. Only AI estimate insert and delete have clear database writes; no complete manual-food CRUD or meal-date navigation data loading. |
| **Analytics** | Weight input, weight history, metric/timeframe selectors, trend visualization and weight logging. | Weight upsert/fetch exists; initial chart and other metric tabs are primarily demo presentation. No persisted workout/calorie aggregate pipeline. |
| **Coach** | Chat screen, prompt suggestions, plateau/overload UI, telemetry cards and “apply swap” toast. Sends user messages to `/api/coach`. | Chat requests reach an Express endpoint, but assistant context is canned rather than user-specific; plateau/overload/swap are presentation behavior, not persisted recommendations. |
| **Desktop dashboard** | Alternate dashboard presentation and route callbacks. | View composition; it shares the same data limitations as mobile screens. |

## 5. Data model and database behavior

### 5.1 Tables in the migration

The migration defines **eight application-owned tables**, not the twelve primary tables mentioned in the plan. Supabase's `auth.users` is a separate platform-owned table referenced by foreign keys.

| Table | Purpose and main relationships |
|---|---|
| `profiles` | One-to-one with `auth.users` via `user_id`; name, optional sex/date of birth/height, activity level, unit and goal preferences, calorie/protein targets. |
| `exercises` | Global preset rows (`user_id IS NULL`) and user-owned custom rows; metadata includes name, muscle group, equipment, movement, target muscle, description, archive flag. |
| `workout_sessions` | A user's workout with start/end, duration, target RPE, tonnage, notes. |
| `workout_exercises` | Ordered exercise membership in a session; references session, owner, and exercise. |
| `workout_sets` | Set-level weight, reps, RIR, warm-up flag, PR flags and completion time; references workout exercise and owner. |
| `food_entries` | Per-user date/meal/name and calories/macros/source. |
| `weight_entries` | Per-user daily weight and note; unique `(user_id, measured_on)`. |
| `reports` | Per-user weekly/monthly metrics JSON and optional summary; read policy exists, but no report-producing implementation exists. |

The migration includes `pgcrypto` and `uuid-ossp`, partial unique indexes for preset/custom exercise names, indexes for common session/food/weight queries, a profile-on-signup trigger, and the `log_workout_set` RPC. The RPC checks `auth.uid()` against the submitted user, verifies the parent workout exercise belongs to that user, calculates Epley e1RM (`weight * (1 + reps / 30)`), excludes warmups from PR checks, upserts a set by client-provided UUID, and returns PR/e1RM fields.

RLS is enabled on all eight tables. Policies scope profiles and user-created rows to `auth.uid()`, allow reads of global exercise presets plus the current user's custom exercises, and allow authenticated users to read their own reports. The plan's migration excerpt and the actual migration are not identical; the migration is the operative database definition.

### 5.2 Entity relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "user_id"
    AUTH_USERS ||--o{ EXERCISES : "owns custom exercises"
    AUTH_USERS ||--o{ WORKOUT_SESSIONS : owns
    WORKOUT_SESSIONS ||--o{ WORKOUT_EXERCISES : contains
    EXERCISES ||--o{ WORKOUT_EXERCISES : performed_as
    WORKOUT_EXERCISES ||--o{ WORKOUT_SETS : contains
    AUTH_USERS ||--o{ WORKOUT_EXERCISES : owns
    AUTH_USERS ||--o{ WORKOUT_SETS : owns
    AUTH_USERS ||--o{ FOOD_ENTRIES : logs
    AUTH_USERS ||--o{ WEIGHT_ENTRIES : measures
    AUTH_USERS ||--o{ REPORTS : views
```

## 6. Implemented data flows and limitations

### 6.1 Authentication and profile

```mermaid
sequenceDiagram
    actor Athlete
    participant UI as AuthScreen / AuthContext
    participant Auth as Supabase Auth
    participant DB as PostgreSQL
    Athlete->>UI: Register or sign in with email/password
    UI->>Auth: signUp() or signInWithPassword()
    Auth-->>UI: Session / user
    Auth->>DB: on_auth_user_created trigger on registration
    DB->>DB: Insert minimal profile (name + user_id)
    UI->>DB: Read profile with user_id filter
    UI-->>Athlete: Render authenticated app
```

The context restores a persisted Supabase session, subscribes to auth state changes, fetches the profile, exposes sign-in/up/out, and updates profile fields. A profile trigger creates a minimal row on signup. If the Supabase URL/key are absent, the client uses placeholder values but shows a warning and auth UI offers demo bypass. This does not mean database access works offline.

### 6.2 Workout logging

```mermaid
sequenceDiagram
    actor Athlete
    participant Screen as ActiveWorkoutScreen
    participant Service as workoutService
    participant DB as Supabase PostgreSQL
    Athlete->>Screen: Start active workout
    Screen->>Service: Create workout_sessions row
    loop Initial / selected exercises
        Screen->>Service: Create workout_exercises row
    end
    Athlete->>Screen: Mark a set complete
    Screen->>Screen: Optimistically toggle local isDone; start rest timer
    Screen->>Service: RPC log_workout_set(set, exercise, user)
    Service->>DB: SECURITY DEFINER RPC; compute e1RM and PR flags
    DB-->>Screen: RPC result; show PR banner if flagged
    Athlete->>Screen: Finish workout
    Screen->>Service: Update ended_at, duration, tonnage, notes
```

Important caveats:

* The active session starts from `INITIAL_WORKOUT_SESSION` in `mockData.ts`; the initial exercise objects do not include database exercise IDs. During DB initialization, the screen generates random exercise IDs for those exercises and attempts to insert them as foreign keys. These IDs are not selected from `exercises`, so the insert can fail.
* `workoutService` catches/logs errors for session and workout-exercise insertion but returns its generated UUID regardless. The screen may then continue using an ID for a row that was never stored.
* If the RPC fails, `logWorkoutSetRpc` attempts a direct `workout_sets` upsert and returns a result with both PR flags false. This fallback does not preserve the RPC's atomic PR evaluation and can disguise the original persistence failure from the UI.
* No durable mutation queue exists. The optimistic `isDone` toggle is React state only; losing the page/session can lose unsynced work. Rest timing uses an interval and does not reconcile elapsed wall-clock time after the app is backgrounded.
* The PR RPC is in the migration, but the client path's parent row and exercise identity issues can prevent it from being used reliably.

### 6.3 Nutrition / meal estimate

```mermaid
sequenceDiagram
    actor Athlete
    participant UI as NutritionScreen
    participant API as Express /api/estimate-meal
    participant AI as Gemini or heuristic fallback
    participant DB as Supabase food_entries
    Athlete->>UI: Enter meal description
    UI->>API: POST description
    API->>AI: Gemini request if GEMINI_API_KEY configured
    AI-->>API: Estimated title, calories, macros, items
    API-->>UI: JSON response
    opt Authenticated user
        UI->>DB: Insert food_entries row (source=ai)
    end
    UI->>UI: Add result to local meal state
```

The browser posts a meal description to Express. The server calls Gemini when configured; on API failure or missing key, it returns canned heuristic estimates. The client can save one aggregate food entry for a signed-in user. On load, it reads today's entries. If there are no rows or a query fails, demo meal state remains; the screen does not clearly distinguish that fallback from real data. The API response is not strictly schema-validated, and the route has no authentication or rate limiting.

### 6.4 Weight logging and analytics

The analytics screen loads up to 30 weight entries for an authenticated user and upserts today's value with an `onConflict` key. The client computes a displayed new-record rolling figure from the latest weight and a prior weight; loaded rows set the rolling average to the row's own value rather than calculating a true seven-day average. Tonnage, 1RM, and caloric-balance views do not have corresponding server aggregates in this repository. Error responses are mostly ignored by the UI.

### 6.5 Coach

The Coach screen posts `{ message, history }` to `/api/coach`. The Express route passes the request to Gemini if available and otherwise picks a hard-coded sports-response template based on keywords. The server prompt and metrics use fixed sample athlete values, not the authenticated user's profile/workout/nutrition data. Chat history exists only in component memory. The “apply swap” UI only shows a toast; it does not change a routine or write a recommendation to the database.

## 7. Implementation plan evaluation

This evaluation reflects checked-in code, not calendar-week assumptions. A phase is not complete merely because its UI is visible.

| Plan phase | Status | What is present | What remains for plan-level completion |
|---|---|---|---|
| **1. Foundations and Supabase setup** | **Partial** | Supabase browser client; initial schema/RLS migration; exercise seed SQL; auth context and signup/login UI; profile trigger. | Verify/apply migrations with Supabase CLI; local Supabase config/workflow and CI migration automation are absent from this tree; secure deployment configuration; align plan and migration schema; robust profile onboarding and account deletion; replace React/Vite assumptions only if Next.js remains the chosen target. |
| **1. Authentication and profiles** | **Partial** | Email/password sign-in/sign-up, confirmation resend, persistent Supabase session, profile fetch/update, sign-out. | No SSR cookie integration (the app is not Next.js); no complete profile setup flow or account deletion; error handling/session edge cases and actual project integration need validation. |
| **2. Exercise library** | **Partial** | Seed file provides 100 presets (62 when this was written); exercise fetch and client-side search/muscle filtering; active-workout exercise picker. | Plan calls for about 100; custom exercise create/update/archive UI is absent; routine/template persistence is absent; seed idempotency/duplicate handling and database setup need verification. |
| **2. Workout logger and PR RPC** | **Partial, high risk** | Active workout UI, session/exercise/set schema, session writes, RPC implementation, timers, vibration and summary stats. | Fix exercise foreign-key mapping and check every write result; make logging retryable/idempotent end-to-end; ensure error states are visible; remove success-shaped fallback for failed RPC; write tests for RLS/RPC/PR rules; confirm session and set data survives reload. |
| **2. Offline workout engine** | **Not implemented** | Optimistic UI state only. | TanStack Query, IndexedDB persistence, durable queued operations, online/auth refresh/replay, conflict handling, queue status/error recovery, and device-level offline tests. |
| **3. Nutrition calculations and AI plan** | **Not implemented as planned** | Meal estimation via Gemini or heuristic fallback; meal-entry schema; profile calorie/protein targets. | No Python BMR/TDEE calculation, Grok integration, nutrition-plan table, plan-generation endpoint, strict model validation/safety bounds, or rate limiting. |
| **3. Food logging** | **Partial** | Today's food query, AI estimate insert, delete, nutrition summary UI. | Full manual CRUD and date selection backed by data; reliable error/loading/empty states; persist all displayed meal details and avoid presenting demo meals as live data. |
| **4. Weight tracking** | **Partial** | Daily upsert/read and weight-entry table. | Correct real 7-day moving average, date/time-zone handling, reliable save feedback, chart data filtered by timeframe, tests. |
| **4. Analytics, reports, PDF** | **Not implemented as planned** | Analytics presentation and reports table schema. | SQL aggregation service, weekly/monthly report creation, report UI/data retrieval, PDF generation/export, FastAPI or chosen equivalent. |
| **5. AI coach and insights** | **Partial UI / prototype API** | Chat request/response, Gemini integration, heuristic fallback, mock telemetry and recommendations. | Verified-user JWT on API, personal data context, safe validated response format, actual plateau/double-progression calculations, durable/applicable recommendations, rate limits and error UX. |
| **5. PWA hardening** | **Not implemented** | Responsive mobile-first layout and safe-area CSS helpers. | PWA manifest/installability, service worker precaching/API bypass policy, offline asset testing, absolute-time rest timer reconciliation, keyboard and iOS/Android device testing. |
| **5. Security and demo readiness** | **Not complete** | RLS policies and RPC user check provide a foundation. | Formal RLS/security review, verify policy behavior in deployed Supabase, API auth/rate limits/input constraints, secrets/environment checks, production PWA and real-device validation, usage guardrails, scheduled project ping. |

### Plan inconsistencies worth resolving

* The plan says the schema has 12 primary tables; the actual migration defines eight application tables.
* The plan describes seven sequential vertical slices but lists eight modules and five grouped phases.
* The plan targets Next.js/PWA + FastAPI/Python + Grok, while repository dependencies and runtime are React/Vite + Express/TypeScript + Gemini. This is a material implementation divergence, not just missing polish.
* The plan's PWA build commands and offline architecture cannot currently be used against this Vite application.

## 8. Key risks and recommended order of work

1. **Repair workout persistence before adding offline replay.** Associate every active-workout exercise with a valid `exercises.id`; have service functions return explicit success/error outcomes; do not report a persisted session if inserts failed; keep RPC failures visible rather than converting them into apparent non-PR success.
2. **Choose and document the target stack.** Either update the plan to endorse the current React/Vite + Express + Gemini approach, or explicitly schedule a migration to Next.js + FastAPI + Grok. Avoid implementing parallel versions of the same capabilities.
3. **Separate demo content from live records.** Add explicit demo/live states, loading/empty/error UI, and avoid silently retaining mock meals/weight histories after a failed or empty database query.
4. **Secure and bound server APIs.** Validate request bodies and response shapes, authenticate requests if responses are user-specific, add abuse/rate controls, and return meaningful failures instead of canned success-shaped responses where the estimate/coach request failed.
5. **Complete core data behavior.** Add persisted routine templates, custom exercises, food CRUD/date selection, true weight averages, and real analytics before claiming those roadmap modules complete.
6. **Implement PWA/offline only after persistence contracts are stable.** Add durable operation IDs, queue lifecycle/error UI, auth refresh/replay rules, and conflict/idempotency tests before relying on offline logging.
7. **Add targeted tests.** There is no configured test runner in `package.json`; start with unit tests for e1RM/PR and weight-average calculations, then integration tests for RLS and workout persistence.
8. **Improve release validation.** The current production build succeeds but emits a warning that the main JS chunk is about 877 kB uncompressed (>500 kB threshold); consider route/component splitting once behavior is stable.

## 9. Verification performed for this assessment

* `npm run lint` — **passed** (`tsc --noEmit`).
* `npm run build` — **passed**; Vite produced `dist/`. Vite reports a large-chunk warning for the main JavaScript bundle.
* Source inspection confirmed the runtime and plan mismatch, the Supabase migration/RLS/RPC objects, and the implemented API routes. No application test script is defined in `package.json`.

These checks establish that the current TypeScript project type-checks and builds; they do not prove that a live Supabase project is configured, migrations are applied, API keys are available, or database/API flows succeed in deployment.
