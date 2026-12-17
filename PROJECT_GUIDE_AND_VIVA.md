# LiftIQ Complete Project Guide and Viva Preparation

Prepared: 30 October 2026. This guide describes the repository at this development stage. It distinguishes implemented code, verified behaviour, demo content and future scope. Read sections 1–5 first, then the file guide, database explanations and viva questions. Do not claim planned features as completed during a viva.

## 1. Project overview

LiftIQ is an AI-assisted workout and nutrition tracking web application for gym beginners and lifters. It brings exercise selection, workout sets, meal intake, body weight and fitness advice into one interface. Its intended benefit is to help users record activity consistently and understand progress without maintaining separate notebooks and spreadsheets.

The product name is LiftIQ. Kinetic Obsidian is the visual theme/branding used in the interface, and Vortex AI is the displayed coach name. These are not separate applications or AI models.

### A 30-second introduction

> LiftIQ is a responsive fitness tracking web application. We use React and TypeScript for the interface, Supabase for authentication and PostgreSQL storage, and FastAPI for server-side Gemini integration. Users can browse exercises and interact with workout, food and weight tracking screens. Our current milestone includes a real AI Coach, validated API contracts and automated backend tests. Reliable workout persistence, personalized nutrition planning and reports are still being completed.

### A two-minute introduction

> The problem we address is fragmented fitness tracking: users may record workouts in one place, meals elsewhere, and have little explanation of their progress. LiftIQ combines these activities in a mobile-friendly web application. Its current architecture is hybrid: the browser communicates directly with Supabase for authentication and simple user-owned data protected by row-level security, while secret-dependent AI requests go through FastAPI. Gemini credentials remain on the backend. The backend bounds inputs, requests structured model output, validates that output and returns explicit errors rather than invented fallback advice. We have implemented the application screens, database schema and exercise catalog integration, partial tracking persistence and live general coaching. This is an intermediate milestone, so we clearly distinguish demo metrics from account data and list the remaining work.

## 2. Scope and development status

### Implemented foundation

- React application with Today, Workouts, Nutrition, Analytics and Coach tabs.
- Dedicated active-workout interface and desktop dashboard view.
- Supabase email signup/login, session restoration, signout and profile retrieval.
- SQL migration with eight application tables, row-level policies, profile-creation trigger, indexes and workout-set RPC.
- Exercise catalog querying and filtering.
- Workout session/exercise/set service functions, with reliability limitations described below.
- Food estimate request, optional confirmed persistence and error display.
- Weight-entry retrieval and upsert integration, with incomplete averaging/error behaviour.
- FastAPI liveness route and validated Coach/meal-estimate routes.
- Server-only Gemini SDK adapter, structured output validation and error mapping.
- Frontend `/api` proxy to FastAPI.
- Automated backend tests and frontend TypeScript/build checks.

### Verification recorded in this session

- Frontend and FastAPI responded successfully to localhost checks.
- Requests to `/api/coach` passed through Vite to FastAPI.
- A real response to the refeed question returned HTTP 200 in approximately 1.56 seconds after configuring Gemini 3.1 Flash Lite.
- 23 backend tests passed; TypeScript checks and production build passed.
- A read-only Supabase query returned 62 active exercise records. The original seed contained 62 presets; the Stage 0 seed contains 100 once applied.
- These are point-in-time checks, not a guarantee of external-service uptime.
- Full signed-in workout/food/weight round trips and exhaustive browser interaction tests were not established by these checks.

### Partial or missing work

- Reliable workout saving and reload, stable retry IDs and visible write failures.
- Complete profile settings and account deletion.
- Custom exercise management and favourites.
- Workout templates and complete editable history.
- Profile-derived nutrition plan, deterministic BMR/TDEE calculations and saved plan versions.
- Complete manual food CRUD, date navigation and weekly breakdowns.
- Correct seven-day weight average and complete weight editing/deletion.
- Real analytics, weekly/monthly reports, AI report commentary and PDF export.
- AI coaching grounded in verified user database context.
- FastAPI token verification, per-user request limits and AI usage auditing.
- Service worker, installation manifest and durable offline mutation queue.

A presentable screen does not prove its data is live. Several cards, readiness scores, streaks, telemetry, graphs and routine suggestions are still demo content.

## 3. Submitted proposal versus locked implementation

The submitted proposal named Next.js, FastAPI, Neon PostgreSQL, Grok, SQLAlchemy/Alembic, custom JWT/bcrypt authentication, Recharts and PDF generation. The later agreed implementation retains React/Vite, Supabase Auth/PostgreSQL and Gemini, with FastAPI as the AI/business-logic service.

The product still targets the same eight modules: accounts, nutrition planning, exercise library, workout tracking, food logging, weight tracking, reports and AI coaching. The technology choices changed. Explain this as a documented architecture revision; do not say the original technology list has been implemented. Acceptance of those substitutions by the instructor has not been established by the code.

The older architecture Markdown also mentions Next.js/Grok/PWA details. It is historical planning material, not a precise description of current code. The newer FastAPI plan is the implementation baseline.

### Locked decisions to remember

- Keep React, TypeScript, Vite and the existing Tailwind interface.
- Keep Supabase Auth, PostgreSQL, RLS and RPC as the data foundation.
- Keep Gemini as the AI provider, called only from FastAPI.
- Do not add Next.js, Grok or another application backend framework to perform this alignment.
- Express is a temporary frontend host, not the home of AI business logic.
- Preserve the existing HMR/watch configuration.

## 4. Current architecture

```mermaid
flowchart LR
    UI[React TypeScript SPA] --> AUTH[Supabase Auth]
    UI -->|User JWT and RLS| DB[Supabase PostgreSQL via PostgREST]
    UI -->|Relative /api requests| HOST[Frontend host and Vite dev proxy]
    HOST --> API[FastAPI on port 8000]
    API --> GEMINI[Google Gemini API]
```

Two application processes run locally: frontend hosting on port 3000 and FastAPI on port 8000. Supabase and Gemini are external services.

The browser owns presentation and session access. PostgreSQL owns durable records and constraints. Supabase handles authentication and translates supported data requests through PostgREST. FastAPI owns AI orchestration, validation and safe errors. Gemini generates advisory content; it does not receive database credentials.

The current FastAPI endpoints are public stateless demo operations. Although the client forwards its bearer token when available, FastAPI does not verify that token or use it as identity. It does not currently read private account context. Authenticated personalized endpoints remain future work.

### Why direct Supabase CRUD is intentional

Simple user-owned reads/writes can go directly to Supabase under RLS. This reduces an unnecessary application-server hop and uses the existing platform's auth/data integration. This is safe only when database ownership policies and constraints are correct. Filtering in React alone is never authorization.

### Why keep FastAPI

AI keys must stay server-side. FastAPI provides typed request validation, asynchronous provider calls, response contracts and generated API documentation. It can later host deterministic calculations and reports without replacing the browser's direct CRUD path.

## 5. Technologies and key concepts

- **React:** builds the UI from reusable components. State changes cause rendering updates.
- **TypeScript:** checks frontend contracts during development; its types do not validate incoming runtime JSON automatically.
- **Vite:** development tooling, module transformation, HMR, production bundling and the development API proxy.
- **Tailwind CSS 4:** utility classes and theme tokens for styling.
- **Express:** currently embeds Vite middleware in development and serves compiled frontend files in production mode.
- **FastAPI:** Python ASGI application exposing the AI routes and OpenAPI documentation.
- **Uvicorn:** ASGI server that runs FastAPI. FastAPI and Uvicorn are different responsibilities.
- **Pydantic:** validates and constrains request/provider-response objects.
- **Supabase:** hosted Auth and PostgreSQL data platform with PostgREST and RLS support.
- **PostgreSQL:** relational database enforcing keys, constraints, transactions, policies and functions.
- **Google Gen AI Python SDK:** provider client used exclusively in the backend.
- **httpx:** HTTP support and TestClient-related testing; its timeout exceptions are handled explicitly.
- **Pytest:** runs backend tests.
- **SVG:** used directly in current chart/visual markup. Recharts is not installed in the current package manifest.
- **UUID:** identifier format used for records; a random UUID does not prove that a referenced parent exists.

## 6. Startup and request flows

### Application startup

1. The browser receives `index.html`.
2. Its module script loads `src/main.tsx`.
3. `createRoot` renders `App` into the `root` element.
4. `App` wraps `MainApp` with `AuthProvider`.
5. The provider restores the Supabase session and retrieves a profile when signed in.
6. The application shows authentication, a loading view, or its tabbed interface.
7. Tab state decides which component renders; there is no React Router or Next.js page router.

### Signup and signin

1. `AuthScreen` gathers email/password and name for signup.
2. `useAuth()` exposes the context's signup/signin function.
3. Supabase Auth performs authentication; our FastAPI server does not store passwords.
4. Signup metadata includes name/full name.
5. The SQL trigger creates a profile after an auth user is inserted.
6. Session changes update the context, and the UI rerenders.
7. Email confirmation may be required by the actual Supabase project configuration.

### Coach request

1. A typed message or suggestion chip calls `handleSendMessage`.
2. The component rejects empty input, bounds message length, appends a user bubble and shows loading.
3. It sends the last 20 conversation entries through `aiRequest`.
4. `aiRequest` obtains the Supabase session and attaches a bearer token when available.
5. The browser posts JSON to `/api/coach` on its own frontend origin.
6. Vite forwards `/api` to FastAPI during development.
7. FastAPI bounds the body and validates `CoachRequest`.
8. `GeminiService.coach` builds general-fitness instructions and serializes the bounded request as model content.
9. The SDK asks Gemini for JSON matching the response schema.
10. Pydantic validates the returned JSON locally.
11. The API returns reply/recommendations; React renders them.
12. On failure, the UI shows an error and clears loading in `finally`.

This is general coaching. Conversation text is context, but verified workout/profile/nutrition database context is not supplied.

### Meal estimation and optional persistence

1. The user submits a description to `/api/estimate-meal`.
2. Pydantic bounds the description; Gemini returns estimated totals and food items.
3. The backend validates finite, nonnegative bounded values.
4. If authenticated, the UI asks for confirmation before saving.
5. Confirmed entries are inserted directly into `food_entries` under RLS.
6. Insert failures produce a visible error; unsaved results are labelled as such.
7. Only aggregate food-entry fields are stored. The current table has no separate item-breakdown or fiber column, so detailed AI items are not durably reconstructed by that insert.

### Workout persistence path and current caveats

The intended chain is session → session exercise → set. The active screen creates a session, links exercises and calls the PR RPC for completed sets. However, predefined exercises may lack real database IDs, and code can substitute fresh random UUIDs that do not match catalog records. Some service errors are logged and swallowed. A fallback set upsert is not checked properly. The UI can mark a set done before confirming persistence. Consequently, this path is implemented but not reliable enough to describe as complete.

## 7. File by file guide

All first-party source/configuration/documentation and static reference assets are covered below. Dependency internals in `node_modules` and `backend/.venv`, Git internals, caches and generated build chunks are generated or external code and are explained by category rather than individually. Never include local secret values in a study guide.

### 7.1 Root files

#### `package.json`

Defines the Node project, dependencies and scripts. `dev` and `start` run `tsx server.ts`; `build` invokes Vite; `lint` runs `tsc --noEmit`; `preview` invokes Vite preview. The lint command is a TypeScript check, not an ESLint ruleset. Dependencies include React, Supabase JS, Vite, Express, dotenv and styling tooling. No JavaScript Gemini SDK remains in the manifest. `clean` removes generated outputs and should not be used on source files.

#### `package-lock.json`

Records resolved npm package versions and integrity data. Commit it to make dependency installation reproducible. It is generated package metadata, not application logic. `npm ci` uses it for a clean reproducible install.

#### `server.ts`

Loads root environment settings with dotenv, resolves its directory using ESM URL utilities, creates Express and starts the frontend listener. The default port is 3000, configurable by `PORT`. Development embeds Vite in middleware mode. Production serves `dist` with SPA fallback. Production `/api` requests receive an explicit proxy-required error unless deployment routing forwards them to FastAPI before reaching this host. There is no AI route implementation here anymore.

#### `vite.config.ts`

Registers React and Tailwind plugins, defines the `@` root alias, and proxies `/api` to `FASTAPI_PROXY_TARGET` or `http://127.0.0.1:8000`. It preserves HMR/watch controls through `DISABLE_HMR`. This proxy is development behaviour; it is not automatically a production reverse proxy.

#### `tsconfig.json`

Configures ES2022 target, ESNext modules, DOM types, bundler module resolution, React JSX transformation, aliases and no emitted JS. `skipLibCheck` skips checking dependency declaration internals. `noEmit` means Vite handles the build output. This configuration does not enable every possible strict TypeScript option.

#### `index.html`

The SPA document shell. It contains viewport/metadata settings, Google Fonts and Material Symbols imports, the root element, and the main TypeScript module script. Its branding includes claims such as velocity tracking that should not be confused with implemented sensors. The current viewport disables user scaling, which deserves accessibility review.

#### `metadata.json`

AI Studio/application metadata describing branding, requested frame permissions and server-side Gemini capability. This is not a web-app install manifest or server configuration.

#### `.gitignore`

Excludes dependencies, build outputs, logs, local environment files, Python virtual environments, bytecode and test caches. An ignored file is excluded from normal Git addition; that is not encryption and does not protect a secret already committed previously.

#### `.env` and `backend/.env`

Ignored machine-local configuration, not files to share. The root environment supplies frontend public Supabase settings and frontend-host settings. FastAPI settings explicitly load `backend/.env`. The existing local Gemini key was configured there without displaying it. A root key alone does not automatically configure FastAPI. Do not add secrets to a `VITE_` variable.

#### `README.md`

Operational quick start, commands, deployment shape, API scope, limitations and verification notes. It is the first document to use when running the project.

#### `liftiq_fastapi_implementation_plan.md`

Current staged baseline: locked React/Vite + Supabase + FastAPI + Gemini architecture; Milestone A submission slice; then authentication/persistence, nutrition/weight correctness, reports, user-grounded coaching and offline hardening. It is a target/work order, not evidence that all checkboxes are implemented.

#### `liftiq_architecture_implementation_plan.md`

Older architecture proposal containing superseded Next.js/Grok choices and later PWA ideas. Retained reference; do not use it to claim those technologies exist in the current build.

#### `PROJECT_ARCHITECTURE_AND_STATUS.md`

Earlier repository assessment and status snapshot. Useful background, but later implementation changes and actual code take precedence over stale status descriptions.

#### `PROJECT_GUIDE_AND_VIVA.md`

This guide. Use it for conceptual study, file ownership, honest status explanation and viva rehearsal. Update it after significant implementation changes.

### 7.2 Frontend entry, types and styling

#### `src/main.tsx`

Imports global CSS and mounts `<App />` with React DOM `createRoot`. The non-null assertion on the root lookup expresses the expectation that `index.html` contains that element.

#### `src/App.tsx`

`AuthProvider` surrounds `MainApp`. Main state includes current tab, active workout visibility, desktop mode, profile modal, completion modal, demo bypass and last-workout summary. It initializes a workout from mock data. Callback props let child components request navigation and workout start/finish. The completion modal currently contains success language that is stronger than the underlying persistence guarantees. Profile display combines real fields and defaults; displaying `goal_weight_kg` as current weight is not a trustworthy current-weight measurement. Tab/view state is not durable across reloads.

#### `src/types.ts`

Shared TypeScript interfaces:

- `ScreenTab`: the five allowed tabs.
- `WorkoutSet`: weight, reps, RIR, warmup/completion and optional PR/e1RM fields.
- `ExerciseItem`: UI identity, optional database exercise/session-exercise identity and sets.
- `WorkoutSession`: workout metadata and exercise collection.
- `MealItem` and `MealGroup`: food breakdown and grouped display data.
- `WeightRecord`: date, weight, delta and rolling-average display fields.
- `CoachChatMessage`: sender, timestamp, text and optional legacy telemetry/sparkline display fields.

A UI ID and database foreign key have different meanings. Optional IDs must be resolved before attempting database writes.

#### `src/index.css`

Imports Tailwind, defines dark-theme colour/font tokens, base body styles, safe-area helpers, hidden-scrollbar styles and Material Symbols rules. It controls presentation, not data processing or persistence.

#### `src/data/mockData.ts`

Exports `INITIAL_WORKOUT_SESSION`, `INITIAL_MEALS`, `INITIAL_WEIGHT_HISTORY` and legacy `INITIAL_COACH_MESSAGES`. The active app still uses the workout/meal/weight examples. Coach now begins with an empty message list instead of the seeded personalized conversation. Mock data is useful for interface development but must not be presented as real account telemetry.

### 7.3 Authentication and browser services

#### `src/context/AuthContext.tsx`

Defines `UserProfile` and the authentication context. Stores user, session, profile and loading state. `fetchProfile` reads the user's profile. An effect calls `getSession`, subscribes to auth changes and unsubscribes on cleanup. Exposed functions include `signInWithEmail`, `signUpWithEmail`, `signOut`, `refreshProfile` and `updateProfile`. `useAuth` rejects use outside the provider. The update function exists, but complete settings UI and account deletion do not. Do not claim a custom password hashing implementation; Supabase owns password handling.

#### `src/lib/supabase.ts`

Reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, checks for missing/placeholding values, creates one browser client and enables session persistence, automatic refresh and URL session detection. The fallback URL/key permit a demo client to construct; they do not establish a real connection. The anon/public key is intended to be public; security depends on correct RLS and platform permissions. Never use a service-role key here.

#### `src/lib/aiApi.ts`

Defines the TypeScript meal-estimate shape and `aiRequest<T>`. Obtains the current session, conditionally adds `Authorization`, posts JSON to `/api/{path}`, uses a 75-second browser abort timeout, reads JSON and throws the safe backend message on non-2xx responses. Its generic return cast is not full runtime response validation. Backend Pydantic validation is the primary contract boundary. Session retrieval occurs before the fetch timeout starts; a stalled auth session operation is a separate possible failure mode.

#### `src/lib/workoutService.ts`

Defines `DbExercise` and the direct Supabase operations:

- `fetchExercisesFromDb`: queries unarchived exercises ordered by group/name; returns an empty list on failure.
- `startDbWorkoutSession`: generates an ID and inserts a session. Currently returns the ID even when insertion fails.
- `addExerciseToDbSession`: generates and inserts a session-exercise row; similarly swallows failures.
- `logWorkoutSetRpc`: calls `log_workout_set`; on RPC error attempts a direct upsert and returns success-shaped computed data without verifying that fallback write.
- `finishDbWorkoutSession`: updates end time, duration, tonnage and notes under a user filter; logs errors without returning a reliable failure result.

These choices explain why visible workout completion is not proof of a persisted workout. Fixes should return typed results, preserve stable IDs and distinguish failed writes explicitly.

### 7.4 UI components

#### `src/components/AuthScreen.tsx`

Signin/register form with loading, error and success states, name validation, unconfirmed-email handling and confirmation resend. Calls context functions and Supabase `auth.resend`. Supports a demo bypass callback. Project configuration determines confirmation requirements; an unconfirmed signup is not necessarily a failed account creation.

#### `src/components/Header.tsx`

Maps tab IDs to titles. Displays branding, desktop/mobile switch, hard-coded 14-day streak and profile trigger/avatar. Props keep navigation ownership in `App`. Its image-error handler hides an unavailable logo; it does not insert the SVG fallback suggested by its comment. Streak and avatar are not computed account data.

#### `src/components/Navigation.tsx`

Maps five tab definitions to accessible-size buttons, highlights the selected tab and calls `onSelectTab`. Safe-area padding supports mobile layouts. It updates React state rather than changing browser routes.

#### `src/components/TodayScreen.tsx`

Displays greeting, readiness/activity cards, nutrition summary, hydration, workout entry points and coaching previews. Queries today's food calories for a signed-in user. Hydration is local component state with a 250 ml increment, not a database hydration log. Empty food results can leave the initial demo total rather than showing zero. Readiness, streak and many summary metrics are static.

#### `src/components/WorkoutsScreen.tsx`

Loads the database exercise catalog, provides search and muscle filtering, and displays hard-coded routine cards. Exercise rows show equipment/muscle details. A start button calls the shared `onStartWorkout`; it does not necessarily construct a new workout containing the exact clicked exercise. The screen is not a full custom-exercise or persisted-template editor.

#### `src/components/ActiveWorkoutScreen.tsx`

Owns active exercises, current exercise selection, elapsed timer, rest countdown, simulated heart rate, PR banner and exercise picker. On mount it creates a database session when authenticated and tries to link initial exercises. `handleUpdateSetValue` edits local fields; `handleToggleSet` marks completion optimistically, starts rest/vibration and attempts the RPC; `handleAddSet` appends a UUID-based set; `handleSelectDbExercise` adds a catalog exercise and links it; `handleCompleteSession` calculates tonnage/duration and attempts the finish update.

Important caveats: seeded exercises may lack valid foreign keys; converted seeded set IDs may be regenerated on repeated logging; unticking a set does not establish deletion of its database record; timers count intervals instead of reconciling absolute timestamps; heart rate is random simulation, not BLE integration. Finishing is not a verified database transaction for the whole workout.

#### `src/components/NutritionScreen.tsx`

Stores meals, selected day, description input, estimation state, errors and quick-log modal state. Loads current-day entries for authenticated users, estimates via FastAPI and optionally confirms insertion to Supabase. Displays daily totals and expanded food items. Preserves genuine zero macros using nullish defaults. `handleDeleteItem` removes the whole food entry/meal, not one separately persisted ingredient; deletion errors are not reliably surfaced. Day navigation, camera/barcode/voice/quick-log widgets are not all complete integrations. Several nutrition/micronutrient values are demo values. UTC date strings are used in current database queries, so local-day boundaries need review.

#### `src/components/AnalyticsScreen.tsx`

Loads up to 30 weight records and displays analytics, metric/timeframe controls and a weight input. Increment/decrement handlers adjust by 0.1 kg. `handleLogWeight` updates local display and attempts a daily upsert. It currently shows saved feedback before verifying the write. Loaded rolling averages equal individual weights, while a newly entered average approximates `(new + previous × 6) / 7`; neither implements the required seven-calendar-day average correctly. Several charts/metrics are illustrative rather than computed reports.

#### `src/components/CoachScreen.tsx`

Maintains messages, input, typing/error state, selected segment and legacy preview UI. `handleSendMessage` bounds text and concurrent sends, posts bounded history, then appends reply plus recommendations. It shows errors and clears loading. Starts with no seeded personalized conversation. Labels advice as general and plateau/overload views as demo previews. `handleApplySwap` displays a preview toast, not an actual routine mutation. No chat persistence or database-context builder exists.

#### `src/components/DesktopDashboard.tsx`

Alternate desktop layout with sidebar, summary widgets and callbacks for navigation/workout start/mobile return. It is primarily a presentation/demo dashboard, not a separate analytics service. Desktop mode changes layout, not the architecture or database.

### 7.5 Backend files

#### `backend/requirements.txt`

Pins direct dependencies: FastAPI 0.135.1, Uvicorn 0.41.0, pydantic-settings 2.13.1, google-genai 1.66.0, httpx 0.28.1 and Pytest 9.0.2. Transitive dependencies are not fully locked by this file. Python 3.11+ is needed, including for `asyncio.timeout`; this machine used Python 3.14.

#### `backend/.env.example`

Secret-free names and defaults for `GEMINI_API_KEY`, `GEMINI_MODEL`, a 60-second provider timeout and JSON-array `ALLOWED_ORIGINS`. Copy to ignored `backend/.env` and supply actual server settings. A blank model is intentional until configured.

#### `backend/app/main.py`

`create_app(settings=None, service=None)` constructs FastAPI, assigns the AI adapter to application state, registers CORS, body-size middleware, exception handlers and routers. Service injection supports isolated tests. POST bodies are read with a 131072-byte limit, including streamed requests; the implementation uses Starlette's internal request body cache. Validation errors are deliberately sanitized. `app = create_app()` exports the ASGI application for Uvicorn.

#### `backend/app/core/config.py`

`Settings` loads `backend/.env` via an absolute path derived from this file. Uses `SecretStr` for the API key, an explicit model string, timeout bounded from 1 to 120 seconds with default 60, and allowed origin list. Unknown environment fields are ignored. SecretStr reduces accidental representation disclosure but does not make a leaked environment file safe.

#### `backend/app/core/errors.py`

`ProviderError` carries a safe error code, message and HTTP status. The main application translates it into the common JSON envelope. It avoids returning raw provider exceptions to browsers.

#### `backend/app/api/routes/health.py`

Public GET `/health` returns `{"status":"ok"}`. This is liveness, not proof that Gemini credentials, database availability or all business features work.

#### `backend/app/api/routes/ai.py`

Defines POST `/api/estimate-meal` and POST `/api/coach`. Each receives a Pydantic request, retrieves the injected service from app state and declares a response model. No Supabase verification dependency exists here yet.

#### `backend/app/schemas/nutrition.py`

Defines `Contract` with `extra="forbid"`, reusable bounded text/numeric aliases, `MealRequest`, `MealItem` and `MealEstimate`. Description length is 1–2000 stripped characters; title/item names 1–200; calories 0–9999; macro/fiber grams 0–999; item weight 0–10000; item count 1–30. Numeric outputs must be finite. These are structural/range controls, not proof that an estimated meal is factually correct.

#### `backend/app/schemas/coach.py`

Defines `HistoryMessage` with user/assistant roles, `CoachRequest` with at most 20 history entries and message length 1–2000, and `CoachResponse` with a 1–4000-character reply and at most five recommendations. Each recommendation uses the bounded message type. Extra fields are forbidden through the shared contract.

#### `backend/app/services/gemini.py`

The server-only provider boundary. `provider_schema` recursively removes unsupported `additionalProperties` keys from the outbound schema while retaining strict local Pydantic validation. `GeminiService.generate` checks configuration, creates an async SDK client with a transport timeout, uses an overall asyncio deadline, sends a JSON payload with separate system instructions, requests JSON/schema output, sets a token cap and temperature, closes the client and validates response text.

Timeouts map to 504; provider 429 maps to a rate-limit error; malformed output maps to 502; other provider failures map to 503. Logs contain exception class/status rather than secret keys or full prompts. `estimate` and `coach` centralize operation-specific instructions. The configured local model is Gemini 3.1 Flash Lite because 3.8 Flash repeatedly hit provider deadlines for the tested question. No fabricated answer is returned on failure.

#### `backend/tests/test_api.py`

Tests health, missing/oversized/invalid inputs, forbidden history role/body identity, missing provider settings, body limit, mocked SDK success for both routes, invalid JSON/shape, timeout/error redaction, schema compatibility and provider 429/503/504 handling. SDK calls are mocked, so tests use no paid model requests or external database. There are 23 passing cases in the latest run. Passing them does not establish RLS isolation or browser correctness.

#### Python package marker files

`backend/app/__init__.py`, `backend/app/api/__init__.py`, `backend/app/api/routes/__init__.py`, `backend/app/core/__init__.py`, `backend/app/schemas/__init__.py`, and `backend/app/services/__init__.py` are empty package markers. They organize imports; they do not contain hidden route logic. There is no current security module, repositories module, reports router or deterministic nutrition-calculation service.

### 7.6 Database files

#### `supabase/migrations/20261028_01_initial_schema.sql`

Defines extensions, eight application tables, unique constraints, foreign keys, RLS policies, new-user profile trigger, PR RPC and query indexes. SQL is the schema source of truth. Do not claim 12 tables merely because an older document says so. `IF NOT EXISTS` on tables does not make the entire migration freely rerunnable: policy creation can still conflict. Applied remote schema must be checked separately when validating deployment.

#### `supabase/seed.sql`

Inserts global exercise presets with group, equipment, movement type, target muscle and description. `user_id` remains null for presets. Check actual insert tuples/query counts instead of trusting the comment's exercise total. It is catalog data, not example user workout history.

### 7.7 Static reference assets

These files live under `public/assets/aistudio/`. Vite copies public assets into the build. They are retained design/reference artifacts, not React entry points. The current SPA runs the components in `src`, not these HTML pages.

- `Image_2_a550ae51.html`: standalone styled reference containing the Nutrition interface.
- `Image_4_4905e089.html`: standalone active-workout reference with exercise/set layout.
- `Image_6_df836275.html`: standalone dashboard/Today reference with greeting and workout cards.
- `Image_8_8daa30f8.html`: retained standalone UI reference HTML; it is not an application route.
- `Image_10_7e172a2b.html`: retained standalone UI reference HTML; no React runtime responsibility.
- `Image_11_a550ae51.html`: retained standalone UI reference HTML; no backend/data-service responsibility.
- `Image_12_0fe35dfa.markdown`: Kinetic Obsidian design tokens and visual specification, including colours and typography.
- `liftiq_architecture_implementation_plan_d35b2e81.md`: public copy of an older architecture plan, not current implementation authority.
- `Image_1_22546507.png`: retained raster design/reference image.
- `Image_3_27f7a7fd.png`: retained raster design/reference image.
- `Image_5_05a7cce8.png`: retained raster design/reference image.
- `Image_7_2e093523.png`: retained raster design/reference image.
- `Image_9_fb758a84.png`: retained raster design/reference image.
- `Gemini_Generated_Image_pqvupipqvupipqvu_18eaa2ec.jpg`: retained generated raster image asset.

Raster filenames alone do not prove their intended screen or active use. Several live components use remote image URLs instead of these local files. Public reference documents should be reviewed before release because they are distributable static content.

### 7.8 Generated and local directories

- `node_modules/`: installed npm dependencies; never explain all third-party files as team-authored work.
- `backend/.venv/`: isolated Python interpreter/packages. Activate it or use its interpreter explicitly.
- `dist/`: Vite-generated `index.html`, fingerprinted JS/CSS and copied public assets. Rebuild rather than hand-edit.
- `__pycache__/`, `.pytest_cache/`, `.pyc`: generated Python caches.
- `.git/`: repository history/index/configuration; not runtime app code.
- Local environment files: machine configuration and credentials, intentionally excluded from the shared source guide.

## 8. Database design explained

### Entities and relationships

`auth.users` is managed by Supabase. The eight application tables are:

1. **profiles:** one profile per auth user; primary key is also the auth-user foreign key. Holds name, optional body/profile information, units and default nutrition targets.
2. **exercises:** global presets or user-owned custom exercises. Null owner means a global exercise; non-null owner identifies a custom record.
3. **workout_sessions:** one row per workout with owner, name, timestamps, duration, RPE target, tonnage and notes.
4. **workout_exercises:** associates a catalog exercise with a session and stores its position. Allows the same exercise to appear in many sessions.
5. **workout_sets:** individual weight/reps/RIR records linked to a session exercise, including warmup and PR flags.
6. **food_entries:** date, meal type, name, calories/macros and manual/AI source for each owned entry.
7. **weight_entries:** owner, date, weight and note, unique per user/date.
8. **reports:** future aggregate metrics and AI summaries, unique per user/period/start date; currently only an ownership read policy exists.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : has
    AUTH_USERS ||--o{ WORKOUT_SESSIONS : owns
    WORKOUT_SESSIONS ||--o{ WORKOUT_EXERCISES : contains
    EXERCISES ||--o{ WORKOUT_EXERCISES : referenced_by
    WORKOUT_EXERCISES ||--o{ WORKOUT_SETS : contains
    AUTH_USERS ||--o{ FOOD_ENTRIES : owns
    AUTH_USERS ||--o{ WEIGHT_ENTRIES : owns
    AUTH_USERS ||--o{ REPORTS : owns
```

Foreign-key deletion rules generally cascade through owned user data/session children. Catalog exercise references use restrict so deleting a referenced exercise does not silently destroy historical workout relationships.

### Constraints

Primary keys identify records. Foreign keys require valid parent records. Check constraints limit such values as positive reps, nonnegative weight, RIR 0–10, permitted meal types and valid weight ranges. Unique constraints prevent duplicate daily weight records and duplicate report periods. Partial indexes distinguish globally unique preset exercise names from per-user custom names.

### Row level security

`auth.uid()` is the authenticated caller identity supplied through Supabase's verified request context. Policies use equality with `user_id`. `USING` determines visible/existing rows that may be operated on; `WITH CHECK` constrains proposed inserted/updated rows. Browser filtering can improve queries but cannot replace these policies.

Global exercises can be read, while custom exercise mutations require ownership. Reports have a user read policy but no ordinary client insert/update policy. The absence of a write policy does not mean reports are generated automatically.

Denormalized ownership on child tables makes filtering convenient, but ownership of the child alone does not prove every parent belongs to the same user. The current policies need cross-parent/tenant integration review. Do not claim a completed security audit.

### Profile trigger

After insertion into `auth.users`, `handle_new_user` inserts a profile. It chooses full name, name, email prefix or Athlete as a fallback. A trigger is database logic responding automatically to an event, not a React effect.

### Indexes

Compound indexes support user/date reads, session exercise order and set order. Indexes can reduce query work but require storage and maintenance. They do not grant access or replace constraints.

## 9. PR calculation and transaction explanation

The RPC is `public.log_workout_set`. The client passes set ID, session-exercise ID, user ID, set number, weight, reps, RIR and warmup status.

The function checks `auth.uid()` equals the requested user, locates the owned session-exercise record, calculates estimated one-repetition maximum and compares working sets against prior maxima for that exercise/user. It then upserts the set and returns its ID, computed e1RM and PR flags.

Epley formula:

```text
e1RM = weight × (1 + reps / 30)
Example: 80 kg × (1 + 6/30) = 96 kg
```

A weight PR and estimated-strength PR differ. A lighter set with more reps may improve e1RM without increasing the maximum weight. Warmups are excluded from PR comparison. The first recorded working set establishes a baseline rather than a PR because previous maxima must be greater than zero.

The e1RM is an estimate, not a measured maximum or guarantee. The function returns e1RM rather than storing a dedicated e1RM column; it can be recomputed from weight/reps.

`SECURITY DEFINER` runs with the function owner's privileges. It requires careful ownership validation and a fixed `search_path`; it is not automatically secure. The current RPC contains checks, but existing-ID conflict ownership, parent consistency, privileges and concurrent PR races still require hardening/tests. One function call gives a transactional execution boundary, but comparison queries alone do not guarantee serial ordering across concurrent requests.

`ON CONFLICT(id)` supports updating the same row rather than creating a duplicate when the same ID is reused. That benefit is weakened if the frontend generates a new ID for every retry. Current retries are not a completed exactly-once sync system.

Tonnage used by the UI is the sum of `weight × reps` for sets marked done. Duration is derived from elapsed seconds. These statistics do not prove corresponding sets were persisted.

## 10. API reference

### Health

```http
GET /health
```

```json
{"status":"ok"}
```

No authentication. Reveals no credentials. Liveness only.

### Coach

```http
POST /api/coach
Content-Type: application/json
```

```json
{
  "message": "How can I build a consistent beginner routine?",
  "history": [
    {"role":"user","content":"I can train three days a week."},
    {"role":"assistant","content":"A simple full-body schedule may fit."}
  ]
}
```

```json
{
  "reply":"Start with a manageable schedule and consistent technique.",
  "recommendations":["Track your sets and reps.","Increase difficulty gradually."]
}
```

Examples illustrate the contract, not a guaranteed model answer. Body-supplied user IDs and system history roles are rejected. The endpoint does not yet verify the attached bearer token.

### Meal estimate

```http
POST /api/estimate-meal
Content-Type: application/json
```

```json
{"description":"A bowl of rice and grilled chicken"}
```

Response fields: `title`, `calories`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, and `items`. Each item includes name, weight, calories and protein/carbs/fat. This endpoint estimates; it does not persist the meal on the server.

### Error envelope

```json
{"error":{"code":"provider_timeout","message":"AI request timed out. Please retry."}}
```

- 422 `invalid_request`: missing, invalid, extra or oversized contract fields.
- 413 `body_too_large`: POST body exceeds 128 KiB.
- 503 `provider_not_configured`: server key/model missing.
- 504 `provider_timeout`: overall, transport or provider deadline failure.
- 429 `provider_rate_limited`: provider limit reached; this is not an implemented per-user app limit.
- 502 `invalid_provider_response`: model JSON fails local validation.
- 503 `provider_unavailable`: other provider failures.
- 502 `api_proxy_required`: production Express has received an API request without the required external routing.

OpenAPI/Swagger documentation is served at `/docs` by FastAPI. The schema is available at `/openapi.json`.

## 11. AI safety and reliability

Keys stay in server environment configuration. Inputs and history have finite bounds. System instructions distinguish general fitness advice from private telemetry and prohibit invented metrics, diagnoses or claims of completed routine updates. Output is JSON validated locally before delivery.

This reduces obvious misuse but is not a formal moderation system. Valid JSON can contain wrong advice, and untrusted history can contain misleading facts. There is no verified personal context, clinical validation or full safety evaluation. The product needs a visible general-advice disclaimer and additional controls before claiming production-ready coaching.

Schema adaptation removes only the provider-incompatible field; it does not remove local `extra="forbid"`. This separates provider dialect compatibility from the application's strict acceptance policy.

The latest backend deadline is 60 seconds and frontend fetch deadline 75 seconds. Timeouts bound waiting; they do not make an overloaded model reliable. Gemini 3.8 Flash returned repeated deadlines, while the tested Gemini 3.1 Flash Lite request succeeded. No automatic cross-model fallback is currently implemented.

## 12. Local setup and demonstration

### Prerequisites

Node/npm, Python 3.11+, a Supabase project with the migration/seed applied, and a Gemini API key/model available to the account. Existing installed environments may already satisfy dependencies.

From the repository root:

```sh
npm install
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

Create ignored root `.env` with public Supabase configuration:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Copy the backend example only when a backend configuration does not already exist. Do not overwrite a configured secret file casually:

```sh
cp backend/.env.example backend/.env
```

Fill its server-side key/model. The local model verified in this session is `gemini-3.1-flash-lite`. Model availability may change.

Terminal 1:

```sh
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Terminal 2:

```sh
npm run dev
```

Visit `http://localhost:3000` and `http://localhost:8000/docs`.

Optional virtual environment activation:

```sh
source backend/.venv/bin/activate
```

Explicit `.venv/bin/python` commands avoid accidentally using global packages. Dependencies should be installed into this venv, not the system interpreter.

### Health and proxy checks

```sh
curl http://127.0.0.1:8000/health
curl http://127.0.0.1:3000/api/coach \
  -H 'Content-Type: application/json' \
  -d '{"message":"Give two beginner training tips.","history":[]}'
```

The second command can incur a real provider request. Use mocked tests for repeated development checks.

### Suggested viva demonstration

1. Explain the problem and show the five-tab layout.
2. Demonstrate signin if a prepared account exists; otherwise clearly identify demo mode.
3. Show catalog search/filter and identify that it queries Supabase.
4. Show workout set fields, RIR and the rest timer; acknowledge persistence work remains.
5. Ask Coach a general fitness question and show `/api/coach` in Network → Fetch/XHR.
6. Open FastAPI `/docs` to show request/response contracts.
7. Show the migration's ownership policy and e1RM function.
8. Run the test suite and explain what is mocked.
9. State remaining milestones without presenting simulated graphs as reports.

## 13. Tests and quality checks

From the backend directory:

```sh
.venv/bin/python -m pytest -q
```

From the root:

```sh
npm run lint
npm run build
git diff --check
```

Latest recorded result: 23 backend cases passed, TypeScript check passed, build passed. Dependency deprecation warnings appeared on Python 3.14. Vite reported a JS bundle above its 500 kB warning threshold. A successful build does not prove every button, database write or report works.

Mocking replaces the SDK boundary with controlled async responses/errors. It makes malformed JSON, timeout and provider failures reproducible without network cost. Separate integration tests are needed for actual Gemini, Supabase writes, cross-user RLS denial and browser flows. No frontend automated test runner is currently configured.

## 14. Troubleshooting

### No visible Coach request

Choose All or Fetch/XHR in browser Network tools, not Font. Send a fresh message. Confirm the request is POST `/api/coach`. If loading starts but no request appears, inspect frontend errors and session retrieval, which precedes fetch.

### Coach 503

Read the safe `error.code`. `provider_not_configured` means check `backend/.env` and restart FastAPI. `provider_unavailable` means an external/API failure; server logs record safe type/status categories. Never paste API keys or complete environment files into screenshots.

### Coach 504

The model did not finish within a deadline. Retry once after checking provider availability, or intentionally configure an available responsive model. Increasing every timeout indefinitely is not a reliable solution.

### Coach 429

The provider quota/request limit was reached. Check the provider account and wait according to its limits. This response does not establish app-side per-user rate limiting.

### Changes to backend environment have no effect

Settings are loaded into the running process. Restart Uvicorn after changes. Root `.env` and `backend/.env` are separate configuration locations.

### Frontend works but API fails

Ensure FastAPI listens on 8000 and Vite proxies `/api` to it. Check `FASTAPI_PROXY_TARGET`. In production configure a real reverse proxy; the Vite development proxy does not ship as runtime production routing.

### Port already in use

Identify the listener before stopping anything:

```sh
lsof -nP -iTCP:3000 -iTCP:8000 -sTCP:LISTEN
```

Restart only this project's processes. Changing frontend ports also requires checking CORS origins when making direct cross-origin requests.

### Supabase signup appears unsuccessful

Check email-confirmation settings and the inbox. An account may exist but require verification. Do not treat every signin error as a schema failure.

### Workout looks saved but is absent after reload

Inspect the session/exercise/set chain, actual exercise UUIDs and error responses. Current service functions swallow failures, so success UI is insufficient evidence.

### Weight graph seems suspicious

Some initial history is demo data. Current rolling-average fields are not a correct seven-day computation. A static graph is not a verified data pipeline.

## 15. Important limitations and next implementation order

First repair stable exercise/session/set identities and return reliable write results. Then verify token authentication before adding private context to FastAPI. Complete profile input and deterministic nutrition calculations, food/weight CRUD and date correctness. Build real aggregate metrics and report authorization before PDF export. Ground coach advice in verified bounded context after those records are dependable. Add offline queue/PWA only after online replay is idempotent and correct.

Security work still includes API token verification, per-user limits, cross-parent RLS/RPC audit, safe production deployment, accessibility review and account-switch/demo isolation. Do not describe CORS, schema validation or a public anon key as complete security by themselves.

Offline caching is not implemented. Responsive design, safe-area CSS and a mobile-like appearance do not make the application an offline PWA. A future worker should cache static assets rather than authenticated responses, and a durable queue must handle stable IDs, retries, token refresh and account changes.

## 16. Viva questions with model answers

### Project and architecture

**1. What problem does LiftIQ solve?**
It combines workout, nutrition and body-weight tracking with advisory AI so a user can build consistent records and eventually understand progress in one interface.

**2. Is the project complete?**
No. This is an intermediate submission with working foundations and live general coaching. Reliable workout persistence, personalized planning and reports remain unfinished.

**3. What is the current stack?**
React/TypeScript/Vite/Tailwind, Supabase Auth and PostgreSQL, and Python FastAPI with Google's Gemini SDK. Express temporarily hosts the frontend.

**4. Why does the stack differ from the submitted proposal?**
The architecture was revised to retain the existing frontend and use Supabase's auth/data foundation and Gemini integration. We document that revision; instructor acceptance should be confirmed rather than assumed.

**5. Does every request pass through FastAPI?**
No. AI operations do; core browser data operations go directly to Supabase under RLS. This is the agreed hybrid architecture.

**6. Why two local servers?**
The frontend host serves development assets; FastAPI runs Python AI logic. Vite forwards relative API requests so the browser uses the frontend origin.

**7. Why not put the Gemini key in React?**
Browser code and build-time public variables are inspectable. The key belongs in backend environment configuration.

**8. What is Express doing if FastAPI is the backend?**
It is only a temporary SPA host with Vite middleware/static hosting. It does not perform AI business operations.

**9. Does Vite's proxy authenticate users?**
No. It routes HTTP requests. Authentication and authorization need independent controls.

**10. Is the current application Next.js or server-rendered React?**
No. It is a Vite SPA rendered in the browser. The older proposal's Next.js SSR design is not current code.

### React and TypeScript

**11. What are props and state?**
Props are inputs supplied by a parent; state is component-managed data whose updates cause rendering changes. App passes navigation callbacks, while Coach owns its conversation state.

**12. Why use context for authentication?**
Multiple screens need the same user/session/profile. Context shares that data without passing it through every intermediate component.

**13. What does useEffect do here?**
It synchronizes components with external activity such as fetching records, auth subscriptions and timers. Cleanup unsubscribes listeners and clears intervals.

**14. Why use functional state updates?**
An update such as `setMessages(prev => [...prev, message])` uses the most recent queued state rather than relying on a possibly stale captured array.

**15. Why use useRef for workout-exercise IDs?**
It retains a mutable lookup across renders without rerendering for every mapping change. It does not persist across a page reload.

**16. Does TypeScript validate Gemini JSON?**
No. Types are erased at runtime. FastAPI/Pydantic validates actual provider data; frontend casts alone do not.

**17. Is navigation URL-based?**
No. App chooses screens using a `ScreenTab` state union. Browser history/deep links are not implemented as a routing system.

**18. What is a controlled input?**
Its value comes from React state and its change handler updates that state, as with Coach message input.

**19. Why do list items need keys?**
Stable keys let React associate rendered items with their identity across updates. Randomly regenerating keys each render defeats that purpose.

**20. Why can local UI state be lost?**
It lives in memory. Durable storage requires a successful database operation or another explicit persistence mechanism.

### Authentication and database

**21. Authentication versus authorization?**
Authentication establishes identity; authorization determines permitted actions. Supabase Auth signs users in, while policies restrict accessible rows.

**22. What is a JWT?**
A signed token containing claims about a session/identity. Reading its payload is not verification; trusted code must validate its signature and applicable claims.

**23. Is FastAPI verifying JWTs now?**
No. The client forwards the token, but current AI routes are generic and do not use it as verified identity. Verification is required before personalization.

**24. Are passwords stored in our tables?**
No. Supabase Auth owns password processing. Our profile table stores application profile data, not passwords.

**25. What is RLS?**
Database policies decide which rows a caller can access, using verified request identity such as `auth.uid()`.

**26. Why is the Supabase anon key public?**
It identifies the public client role/project access path. It is not a service-role secret; RLS and permissions must still enforce ownership.

**27. Can a frontend user_id filter secure data?**
No. A client can alter a request. Database policies must independently enforce ownership.

**28. What is normalization in this schema?**
Sessions, catalog exercises, session-exercise associations and sets are separate related entities rather than repeated fields in a single huge row. Ownership is also denormalized on children for policy/query convenience.

**29. Why separate exercises from workout_exercises?**
The catalog describes an exercise once; the association describes that exercise's place in a specific workout.

**30. Why use foreign keys?**
They maintain referential integrity. A newly generated UUID cannot substitute for an existing catalog parent.

**31. Why one weight record per user/date?**
The unique constraint supports daily upsert and prevents accidental duplicate daily rows. Multiple daily measurements would require a different model.

**32. What is an index?**
A data structure that helps selected queries find/order rows more efficiently, with storage and update costs.

**33. What is a database trigger?**
Logic automatically executed for a database event. Our trigger creates a profile after an auth user is inserted.

**34. What is an RPC?**
A client-invoked database function. Our set RPC combines ownership checks, PR calculations and a write in one call.

**35. Is SECURITY DEFINER automatically safe?**
No. It runs with elevated function-owner privileges, so explicit authorization, object resolution and conflict handling need careful review.

**36. Are all security controls tested?**
No. API contract/error tests exist, but live cross-user RLS/RPC isolation and parent-ownership cases need integration coverage.

### Workouts and calculations

**37. What is RIR?**
Reps in reserve: the user's estimate of repetitions remaining before failure. The database bounds it from 0 to 10.

**38. What is e1RM?**
Estimated one-repetition maximum. The SQL uses Epley's formula: weight multiplied by one plus reps divided by 30.

**39. Why not count warmups as PR attempts?**
The current rule excludes warmups to compare working performance consistently. It is an application rule, not a universal physiological guarantee.

**40. Is the first working set a PR?**
Under the current SQL, no. It establishes a baseline because prior maxima must be positive before flags are set.

**41. What is workout tonnage?**
The sum of weight times reps for completed sets. It is a workload measure, not direct muscle growth or calorie expenditure.

**42. What is an optimistic update?**
The UI changes before the write is confirmed to feel responsive. It needs rollback/error handling; our current workout flow needs improvement there.

**43. What is idempotency?**
Repeating an operation with the same identity does not create unintended duplicates. Stable set IDs and correct upserts help, but current frontend retries are not fully reliable.

**44. Why is online correctness needed before offline sync?**
A queue will replay the same operations. If ownership, parent IDs, retries or success detection are wrong online, offline replay makes failures harder to resolve.

**45. Is the rest timer background-safe?**
Not fully. It decrements intervals. A better implementation stores an absolute end time and reconciles on visibility changes.

**46. Is heart rate real?**
No. It is randomly simulated UI telemetry. Wearable integration is outside the submitted scope.

**47. Is the seven-day weight average correct?**
No. Current code uses placeholder/approximate values. A correct implementation needs a defined seven-day window and missing-day policy.

### FastAPI and AI

**48. Why Pydantic?**
It validates real request/response values and bounds fields before use. This avoids trusting arbitrary JSON just because it arrived successfully.

**49. Why asynchronous Gemini calls?**
The server spends time waiting for network I/O. Awaiting async calls allows the event loop to serve other work while waiting; it does not make the model itself faster.

**50. What does response_model do?**
It declares the response contract for documentation and validation/serialization at the route boundary.

**51. Why JSON structured output?**
The UI can consume predictable fields instead of parsing free-form text. It still requires local validation and does not guarantee factual accuracy.

**52. Why remove additionalProperties from the provider schema?**
The provider schema dialect rejected that field. We adapt the outbound schema and retain strict local extra-field rejection.

**53. Why limit history?**
It bounds request size, cost and context exposure. We send the last 20 entries, not an unlimited conversation.

**54. Can the model update workouts itself?**
No. There is no tool/action pipeline permitting it to mutate the database. A preview toast is not a saved routine change.

**55. Why switch Gemini models?**
3.8 Flash repeatedly exceeded provider deadlines in testing. The configured 3.1 Flash Lite model successfully answered the same question through the proxy. We stayed with the locked Gemini provider.

**56. What happens without a key?**
The service returns a clear 503 configuration error. It does not pretend that a hard-coded answer came from Gemini.

**57. Does a health 200 prove AI works?**
No. Liveness only proves the API process can serve that route. A real provider request is a separate integration check.

**58. Is CORS authentication?**
No. CORS controls browser cross-origin access. It does not identify users or block every non-browser caller.

**59. Does a 429 response mean our own rate limiting exists?**
No. Current code maps a provider rate-limit response. Per-user application limits are still planned.

**60. What is the body limit?**
128 KiB for POST requests, plus tighter field/history limits. It prevents unnecessarily large buffered input, not all forms of abuse.

**61. Why not return raw exception messages?**
They can expose credentials, provider details or internal implementation. The API returns safe categories; logs use bounded type/status information.

**62. Does valid AI JSON mean safe medical advice?**
No. Schema validation only enforces shape/ranges. Advice remains general and needs disclaimers, moderation and further evaluation.

### Testing and deployment

**63. What do the 23 tests prove?**
They verify selected API contracts, validation, schema compatibility and mocked provider success/error handling. They do not prove every feature or live service is correct.

**64. Why mock the SDK?**
To make tests fast, deterministic and free from network cost or provider instability.

**65. What is the difference between unit and integration testing?**
Unit tests isolate a component; integration tests check boundaries working together. FastAPI TestClient tests with a mocked provider verify an API slice, while a real Gemini request checks an external integration.

**66. What does npm run lint do here?**
It runs TypeScript without emitting output. It is not a full lint/security/browser test suite.

**67. What is the build warning?**
The main JS bundle exceeds Vite's warning threshold. The build succeeds, but code splitting and performance review are future improvements.

**68. What is a virtual environment?**
A Python environment with isolated packages/interpreter paths, reducing dependency conflicts with other projects.

**69. How does production API routing work?**
A deployment proxy must route `/api` to FastAPI and other requests to frontend assets. Vite's development proxy is not a deployed production service.

**70. What are the next priorities?**
Reliable workout persistence and authorization, complete profile/nutrition/weight behaviour, genuine reports/PDF, grounded coaching and then offline hardening.

## 17. Rapid revision sheet

Memorize these accurate statements:

- React/Vite SPA; not Next.js.
- FastAPI handles AI; Express hosts frontend assets.
- Supabase handles authentication and PostgreSQL data access.
- User-owned direct CRUD relies on RLS, not UI filters.
- Eight application tables in the migration; auth.users is platform-managed.
- Latest checked catalog had 62 active exercises; do not trust the seed header's count.
- Gemini key is server-only; local model is configured explicitly.
- Coach is live but general, not grounded in private account records.
- Input/output contracts are Pydantic models with finite bounds.
- Provider failures are explicit; there is no invented AI-success fallback.
- e1RM = weight × (1 + reps/30); first working set is a baseline under current rules.
- Workout persistence and seven-day averages still need correction.
- Reports/PDF and offline queue are not implemented.
- Latest recorded checks: 23 backend tests, frontend TypeScript check and production build passed.

## 18. Claims to avoid in the viva

Do not say that every dashboard value is real, all writes are reliable, the coach reads the user's workout history, JWT verification is complete, the RPC is fully audited against races/cross-user conflict cases, all nutrition mathematics are implemented, or the app is an offline PWA. Do not describe the public static reference pages as active React routes, the proposal's future technologies as installed packages, or successful tests as proof of production readiness.

A strong viva answer explains the actual code, gives the reason for a design choice, and states its present limits clearly.
