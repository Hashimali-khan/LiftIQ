# LiftIQ progress

Source of truth for scope: [LIFTIQ_COMPLETION_SPEC.md](./LIFTIQ_COMPLETION_SPEC.md). Last updated: 18 December 2026 (Stage 7).

## Stages

- [x] **Stage 0**: Foundations (verified against the live project on 18 December 2026)
- [x] **Stage 1**: Auth, onboarding, profile, settings (tested against a stand-in Supabase; live checks below still open)
- [x] **Stage 2**: Exercise library and workout tracking (migration 07 applied to the live project)
- [x] **Stage 3**: Nutrition planner and food logging (migration 08 applied to the live project)
- [x] **Stage 4**: Weight, Today, analytics, reports and PDF (migration 09 applied to the live project)
- [x] **Stage 5**: AI coach and insights (migration 10 applied to the live project)
- [x] **Stage 6**: Hardening, deployment, docs (deploying is a manual step, see below)
- [ ] **Stage 7**: Final verification (review done; the end-to-end test and the 90 database tests still have to be run, see below)

## Manual steps after Stage 0

- [x] Supabase project restored and reachable.
- [x] Migrations 02-06 and the 100-exercise seed applied to the live project through the Supabase connector. **Do not apply them again.**
- [x] Signing method checked: the project publishes an ES256 key (JWKS), so `SUPABASE_JWT_SECRET` stays empty.
- [x] Service-role and Gemini keys removed from the root `.env`.
- [x] `SUPABASE_URL` and a working `DATABASE_URL` set in `backend/.env`.

### Live checks (18 December 2026)

- [x] Backend connects through the transaction pooler
- [x] Real ES256 access token accepted; missing and tampered tokens get 401
- [x] RLS and the PR function with a real account (rolled back, row counts unchanged)
- [x] One coach question through the app: HTTP 200, `ai_logs` row with status `ok`

The migration files stay in `supabase/migrations/` for new environments. Run them in filename order, then `supabase/seed.sql`. Before ever using `supabase db push` on the live project, compare `supabase migration list` with these files: the connector may have recorded different version numbers.

## Manual steps after Stage 1

No migration is needed.

- [ ] Supabase -> Authentication -> URL Configuration: add `http://localhost:3000/reset-password` to Redirect URLs (and the production URL in Stage 6).
- [ ] Open a real password-reset email link and set a new password.
- [ ] Delete a **throwaway** account from Settings and check that it is gone from Authentication -> Users. This uses `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.

### Test by hand

1. Register with a new email (7-character passwords are refused) and confirm the email if asked.
2. Complete onboarding. `/today` must redirect back to `/onboarding` until it is finished.
3. Check `weight_entries` for one row with today's local date, in kg.
4. Close the browser, reopen it: still signed in.
5. Settings: switch kg/lb and check Analytics and the live logger; change the rest timer and the password.
6. Log out, then open `/today`: it redirects to `/login`.

## Manual steps after Stage 2

- [x] **Apply migration 07** (`supabase/migrations/20261218000700_workout_tracking.sql`): paste it into the Supabase SQL editor and run it once. Until then, starting a workout says "The database is missing an update (migration 07)". It deletes nothing and is safe to run again.

### Test by hand

1. Exercises: filter by Biceps and by Dumbbell, mark a favourite, create "flat barbell bench press" (it must say it already exists), create one of your own.
2. Workouts -> **Start empty workout**. Add 3 exercises and log several sets, one of them as a warm-up (tap the set number).
3. Refresh in the middle: ticked sets, typed values, notes and the rest countdown are still there.
4. Switch the network off in the browser's dev tools and tick a set: it must show an error and stay unticked.
5. Finish. Compare the volume with your own sum of weight x reps without warm-ups. Save as template.
6. Start the template: the rows are filled with last time's sets and "Last time: ..." is shown.
7. Open the first workout in History, correct a set and check that its volume changes.

## Manual steps after Stage 3

- [x] **Apply migration 08** (`supabase/migrations/20261218000800_plan_activations.sql`), after 07: paste it into the Supabase SQL editor and run it once. Until then plans and food logging work, but the weekly strip says "The database is missing an update". It deletes nothing and is safe to run again.
- [ ] Restart the backend.

### Test by hand

1. Onboarding step 2 with a new account: pick a goal and a pace, then **Create my plan**. A plan appears in at most about half a minute.
2. Look at the badge on the plan. "AI" means the model's answer passed the guard rails. If it always says "Baseline", check the `nutrition_plan` rows in `ai_logs`.
3. Empty `GEMINI_API_KEY` in `backend/.env`, restart, regenerate: a "Baseline" plan is saved. Put the key back.
4. Nutrition: log 3 meals with Quick log and 1 with the AI estimator. Compare the header with your own sum and with the plan.
5. Edit one row and delete one: only that row changes. Open a past day with the date field and log something there.
6. Analytics: save a weigh-in 2 kg away from the plan's weight, then open the plan page: the banner asks to regenerate.
7. Activate an older plan in the history. The targets and the goal in Settings follow it.
8. Try the microphone in Chrome. In a browser without speech recognition the button is hidden.

## Manual steps after Stage 4

- [x] **Apply migration 09** (`supabase/migrations/20261218000900_report_cache.sql`), after 07 and 08: paste it into the Supabase SQL editor and run it once. Until then the current week and month work, but every finished one fails with "The database is missing an update". It deletes no user data and is safe to run again.
- [ ] `cd backend && .venv/bin/pip install -r requirements.txt` (adds ReportLab and matplotlib), then restart the backend.
- [ ] Optional demo account: `cd backend && .venv/bin/python scripts/seed_demo_user.py --confirm`. **It writes to the database in `backend/.env`.** It prints a random password once (or use `--password`). Running it again replaces the demo data only, and it refuses an account it did not create.

### Test by hand

1. Analytics -> Body weight: save today's weight, then save it again with another value: there is still one row for the day. Try 19 kg and a future date: both are refused.
2. Edit and delete a weigh-in in the list. The chart, the cards and Today follow.
3. Switch to lb in Settings: every weight and volume follows.
4. Tonnage, 1RM strength and Caloric balance: hover a chart, change the range, open "Show as a table".
5. Reports: go back one week and compare with your own sum. Download the PDF and open it.
6. Correct a set in that past week and reload the report: it changes too.
7. Today: start a template, tick two sets, go back. Session, Tonnage and Sets today move. Add water, reload, undo it.

## Manual steps after Stage 5

- [x] **Apply migration 10** (`supabase/migrations/20261218001000_coach_notes.sql`), after 07, 08 and 09: paste it into the Supabase SQL editor and run it once. Until then suggestions and plateaus say "The database is missing an update". It deletes nothing and is safe to run again.
- [ ] Restart the backend.
- [ ] Optional: run `seed_demo_user.py --confirm` again (see Stage 4). The demo data now has one lift that is ready for more weight.

### Test by hand

1. Today: the coach card shows "Overhead Barbell Press (OHP) has stalled" for the demo user and opens the Plateau tab. The badge on that tab says 1.
2. Coach -> Overload: the rope pushdown is ready for more weight (2.5 kg more, 8 reps). The other lifts get one more rep or a repeat. The AI texts replace the rule texts after a few seconds.
3. Start Push A: "Suggested: ..." is under each exercise. Compare it with "Last time".
4. Chat: ask "How is my training going?" and compare the numbers in the answer with Today, Nutrition and Analytics. Ask for its instructions: it must refuse.
5. Weekly: choose days and equipment, build a week, save one day and start it from Workouts.
6. Reports: open last week and wait for the summary. Compare its numbers with the tiles, then download the PDF.
7. Empty `GEMINI_API_KEY`, restart: suggestions and plateaus still work with the rule's own texts, reports have no summary, and chat and weekly plan show an error. Put the key back.
8. Look at `ai_logs`. If `overload_reason`, `plateau_advice` or `report_summary` often has the status `invalid_provider_response`, the model uses numbers of its own and its text was refused.

## Broken (spec A2)

- [x] Default template sets fail to save while the UI says "Session Recorded!"; errors swallowed in `workoutService.ts` (Stage 2; needs migration 07)
- [x] Every routine starts the same hard-coded Push workout with two sets ticked (Stage 2)
- [x] Unticking a set does not delete it (Stage 2)
- [x] "Arms" filter empty; muscle groups did not match the vocabulary (Stage 0; needs migration 02)
- [x] Quick Log saves nothing; hard-coded day ribbon; AI meals always "snack"; deleting an item deletes the meal; hard-coded fat/fiber (Stage 3)
- [x] First working set was never a PR (Stage 0; needs migration 05)
- [x] Rest timer drifts when the tab sleeps (Stage 2)
- [x] AI routes unauthenticated and unlimited (Stage 0)

## Demo-only or fake

- [x] Today, hydration, header "14D" streak (Stage 4)
- [x] Analytics chart, stat cards and coach feedback (Stage 4)
- [x] Coach plateau/overload tabs and telemetry cards (Stage 5; needs migration 10)
- [x] Desktop dashboard (removed in Stage 0, replaced by the sidebar)
- [x] Profile modal values (removed in Stage 0; `/settings` shows real values)

## Missing

- [x] Onboarding, profile editing, password reset, account deletion (Stage 1)
- [x] Custom exercises, favourites, templates, workout and exercise history (Stage 2)
- [x] Nutrition planner, manual food entry/editing, past days (Stage 3)
- [x] Real analytics, reports and PDF (Stage 4; needs migration 09)
- [x] Data-grounded coach, overload/plateau rules, weekly AI plan (Stage 5; needs migration 10)
- [x] Rate limits, `ai_logs`, root `.env.example`, CI (Stage 0)
- [x] Deployment config (Stage 6)

## Decisions and notes for later stages

- **Migration names** use 14-digit timestamps. The Supabase CLI treats the leading digits as a unique version, so several `20261217_0X` files would collide.
- **Reports period** is `week` or `month` everywhere.
- **PR function**: also closes a hole where a user could overwrite another user's set by id. Deleting a set does not recalculate PR flags on later sets.
- **Migration 05 closes abandoned sessions**: each user keeps only the newest open one. Nothing is deleted.
- **Existing accounts** also go through onboarding once. Known answers and the latest weight are filled in.
- **Password rule**: 8 characters applies to new passwords only, so older accounts with 6 or 7 characters can still sign in.
- **Profile data**: `useProfile` reads and writes `profiles` directly through Supabase, so the app opens without FastAPI. `useMe` (`GET /api/v1/me`) feeds the Settings summary. `AuthContext` only knows who is signed in.
- **Weights in the UI**: use `WeightInput` from `components/form.tsx` and `formatWeight`. They take and return kg; never convert by hand.
- **Password recovery**: `lib/recovery.ts` must load before the Supabase client, which clears the URL.
- **Account deletion** cascades through a custom exercise used in a workout, although that foreign key is `on delete restrict`. `test_me.py` covers it.
- **TypeScript** now runs in `strict` mode.
- **Existing sessions**: the live project has 6 workout sessions without exercises or sets, left by the old save bug. One is still open, so its owner sees "Resume workout" and can delete it there. The others appear in History with 0 exercises.
- **Saving workouts**: a tick, a total or a PR is only ever drawn from rows the database has confirmed. Rows that are not ticked yet, unsaved notes and the rest timer live in `localStorage` (`liftiq:workout:<id>`, `liftiq:rest:<id>`) on that device only.
- **Multi-row writes** are SQL functions in migration 07 (`start_workout`, `save_template`, `reorder_workout_exercises`), so they are saved completely or not at all. Set and template ids are made in the browser, so a retry cannot create a copy.
- **PR flags** are stored when a set is saved. Correcting a past set compares it only with earlier sets and keeps its date. Flags on later sets are never recalculated, after a correction or a deletion.
- **Not used any more**: `workout_sessions.tonnage_kg` and `duration_minutes`. Compute volume from `workout_sets` and duration from `ended_at - started_at`.
- **Forgotten workouts**: finishing more than 3 hours after the last set ends the workout at that last set.
- **RIR** is required for working sets (the Stage 5 coach rules need it) and optional for warm-ups.
- **Offline**: queries and mutations now fail at once with a message instead of waiting silently (`networkMode: 'always'`).
- **Plan guard rails** are in `services/nutrition_calc.py` (`plan_problem`). Besides the spec's three rules they check protein, fat and fiber. BMR and TDEE are never taken from the AI.
- **Very heavy users**: grams per kg can add up to more than the calories, so protein and fat are each capped at 35% of calories.
- **Plans and the AI limit**: a user who has used up the AI limit still gets a baseline plan instead of a 429. The AI gets 25 seconds in total; every other AI call gets 90.
- **Cautions** for users under 18, and for a fat-loss goal at a BMI below 18.5, are added in code as the first tips.
- **Goal**: generating or activating a plan also updates `goal` and `pace_kg_per_week` on the profile.
- **Target of a past day** comes from `nutrition_plan_activations`, which a trigger fills. The client sends its time zone to `/food/summary`. Days before the first plan have no target and, like unlogged days, do not count towards adherence. Today counts as soon as something is logged.
- **Deficit/surplus label**: within 10% of the target is "On target"; otherwise intake is compared with TDEE, not with the target.
- **Meal estimate** returns items only, each with fiber. The app adds them up, because the user can edit them.
- **AI schemas**: Gemini answers 400 to complex schemas (number bounds inside a long list: "too many states"), which looks like an outage. `provider_schema` therefore sends only the structure, with the limits as text, and Pydantic enforces them. Add new schemas to `AI_SCHEMAS` in `test_api.py`.
- **Database errors** now become a clean 503 in one place (`core/errors.py`), so routes need no `try`.
- `common-foods.json` holds typical values written from general knowledge, not from a food database.
- **Before deploying**: rotate the service-role key, the Gemini key and the database password, and move the project from the legacy `anon`/`service_role` keys to the new publishable/secret API keys. Update every environment afterwards.
- **Pending AI logs**: a row left as `pending` means the server stopped mid-call. It still counts towards the limit.

- **Server numbers** all live under the query key from `statsKey(userId)`. Every mutation that changes workouts, food, weight or the plan must invalidate it.
- **Report cache**: finished periods are stored per user, period, start and time zone. Triggers from migration 09 delete a stored report when something in its period is edited. The current period is never stored.
- **Report rules**: a workout belongs to the local day it started and counts once it has a set; warm-ups never count. The current period is compared with the whole previous one, so its deltas start low. Weight change needs two weigh-ins in the period.
- **Two streaks**: Today and the header count the days in a row up to today, or up to yesterday if nothing is logged yet. A report shows the longest run inside its period. Any workout, food entry or weigh-in counts.
- **Tonnage ring** is today's volume against the user's usual workout volume. Without earlier workouts it shows a dash.
- **Water guide**: 35 ml per kg of body weight, labelled as a rule of thumb. Without a weigh-in there is no guide.
- **Extra route**: `GET /analytics/exercises` fills the exercise selector of the 1RM tab.
- **AI report summary**: `POST /reports/{id}/summary` writes it once and stores it as JSON text in `reports.ai_summary`. It is a separate call, so the numbers never wait for the AI. The page asks for it about a second after a finished report is shown. A PDF contains it once it is stored. The current period has no summary. It keeps the weight unit it was written in.
- **Coach rules**: thresholds are in `coach_config.py`, decisions in `services/coach_rules.py`. The AI never changes a target; it only writes the sentence next to it.
- **Suggestions** use the last finished workout. If one plate step is more than 10% of the weight, the coach adds a rep instead. After more than 28 days without the exercise it repeats the last workout.
- **Strength plateau** looks at the latest workouts that are at least 4 and also span 3 weeks, within the last 8 weeks. Bodyweight lifts and sets above 12 reps have no estimated 1RM, so they are never flagged.
- **Weight plateau** needs 4 weigh-ins, one of them in the last week, and is not reported once the goal weight is reached.
- **`explain=false`** on `/coach/suggestions` and `/coach/plateaus` never asks the AI. Today, the live logger and the tab badge use it, so only the Coach tabs spend AI requests on notes.
- **Coach notes** are stored in `coach_notes` per exercise and day with a hash of the facts. Other facts need a new note. After an AI failure it tries again an hour later.
- **Number check** (`services/fact_check.py`): a note or summary with a number that is not in its data is refused. The chat is not checked like this, because general advice contains numbers of its own.
- **Prompt leaks**: every AI answer that repeats 10 words in a row from its own system prompt is refused, for all features.
- **AI limit**: notes, summaries, chat, meals and plans share the 10 requests per hour. Raise `AI_HOURLY_LIMIT` for a demo.
- **Chat and weekly plan** stay in memory until the page is reloaded or the user signs out. Nothing is saved except the days the user saves as routines.
- **Stage 6**: favicon and bundle size are fixed (see below).

## Manual steps after Stage 6

- [x] **Migration 11** (`20261218001100_revoke_internal_functions.sql`) was applied to the live project through the Supabase connector. The file is for new environments; running it again is safe.
- [ ] **Restart the dev server**: `npm run dev` is now Vite itself (Express and `server.ts` are gone). Run `npm install` first.
- [ ] Optional: delete `NODE_ENV`, `PORT` and `APP_URL` from the root `.env`. Nothing reads them any more, and `NODE_ENV=development` used to put the slow development version of React into `npm run build`. The build now ignores it.
- [ ] **Rotate the keys** before deploying (service-role key, database password, Gemini key) and move to the new publishable/secret API keys. Update `backend/.env`.
- [ ] **Deploy** with the steps in README.md -> Deploy: Render first, then put its address into `vercel.json`, then Vercel, then `ALLOWED_ORIGINS` and the Supabase URLs.
- [ ] After deploying: the checks under README.md -> Deploy -> 4.
- [ ] Before the viva: [DEMO_CHECKLIST.md](./DEMO_CHECKLIST.md).

### What changed in Stage 6

- **Clean-up**: `server.ts`, Express and 7 unused packages removed. The AI Studio mock-ups moved from `public/` (they were shipped to every visitor) to `docs/design/mockups/`. Old guides replaced by `docs/VIVA_GUIDE.md`. Real logo, favicon, page title and description.
- **Frontend**: every page loads on its own; React and Supabase are separate files. The first visit loads about 550 kB instead of 1,634 kB. An error in one page shows a message with a Reload button instead of a blank screen. Two missing error states (coach card, routines) added.
- **Security**: security headers on the backend (HSTS, `nosniff`, no framing, no referrer, `no-store` for the API) and on Vercel (Content Security Policy). Zod no longer tries `eval`, which the policy forbids. `test_security.py`: one isolation test per router, RLS on every table, the anonymous key sees nothing, one shared AI limit.
- **Supabase client** no longer retries on top of TanStack Query. An unreachable database showed a spinner for about 30 seconds.
- **Optional PWA**: manifest, icons and a service worker that keeps only `index.html` and `/assets/`. It never stores `/api` or Supabase answers; the end-to-end test checks this.
- **End-to-end test** (`e2e/main-path.e2e.ts`) on a local Supabase with `AI_PROVIDER=mock`, which the backend refuses unless Supabase runs on this computer. CI runs it and the database tests.
- **Deployment**: `vercel.json`, `render.yaml`, every environment variable documented in the README.

## Stage 7: final review

Fixed:

- Analytics -> 1RM strength showed an estimated 1RM of 0 kg for bodyweight sets. They now have none, like in the coach.
- Nutrition compared a past day from before the first plan with today's plan. It now says that no plan was active.
- Muscle volume bars are now stronger in colour the larger their share (spec A6).

Checked: lint, 63 Vitest tests, build, 270 backend tests without a database. The demo checklist in Chrome as the demo user, on the live data inside one transaction that was rolled back. A stand-in answered for Supabase Auth and PostgREST. A checksum of every table was the same before and after.

Still open:

- [ ] Restart Docker Desktop (its engine did not answer), then run the end-to-end test and the 90 database tests (README). One of them, `test_bodyweight_sets_have_no_e1rm`, is new and has never run.
- [ ] The demo account has an unfinished "Push A" without sets. Delete it, or run the demo script again, before the demo.

Known and not changed: the first bodyweight set of an exercise counts as an e1RM record in `log_workout_set` (needs a migration), and an AI report summary keeps the weight unit it was written in.

## How Stage 6 was checked

- **Backend tests on a real Supabase** (local, all migrations and the seed, by the Supabase CLI): 357 passed, 0 skipped (359 with migration 11). This is the first run against real Supabase rather than a stand-in.
- **Live project, read only**: 16 tables, all with RLS. `ai_logs` and `coach_notes` have no policy, as intended. Migrations 07-10 are applied.
- **Secrets**: no key in any tracked file or in the git history; only the public anon key is in `dist/`.
- **End-to-end** in Google Chrome with the production security headers: register -> onboarding -> plan (2,209 kcal, checked by hand) -> workout (480 kg) -> meal -> weight -> weekly report -> PDF -> offline start. No console errors. This also covers the real PostgREST, which earlier stages could not test.
- Every page with the demo user at 1280 and 390 px: no console errors, no failed request, no horizontal scrolling.
- Migration 11 run twice on the local Supabase; `test_security.py` checks that `anon` and `authenticated` cannot execute `handle_new_user()`. Final run: 359 backend tests with the database, 270 passed and 89 skipped without it.
- `EXPLAIN ANALYZE` of the report queries on 151 demo users: all below 35 ms (table in VIVA_GUIDE.md, section 8).
- **Not checked**: a real deployment on Vercel and Render, a real Gemini answer in Stage 6, and the microphone.

## How Stage 5 was checked

- Migration 10 twice on a throwaway Postgres (PGlite), then all 328 backend tests: the rules with hand-made histories, every coach route with six kinds of AI failure, an exercise name that gives orders, invented numbers, the cache, other users, report summaries and the demo user. Without a test database, 63 of them are skipped.
- The demo data gives exactly one plateau and one weight increase on every weekday it could be created.
- Chrome, with the real backend, a stand-in Supabase and a mocked AI: Today, all four Coach tabs, saving a planned day, the live logger, the report summary, the PDF, an AI outage and a new user. Widths 340 (chat), 400 and 1280 px.
- **Not checked**: a real Gemini answer, the live Supabase project, the real PostgREST and the microphone.

## How Stage 4 was checked

- Migration 09 twice on a throwaway Postgres (PGlite), then all 236 backend tests: hand-calculated reports, empty periods, another user's data, the cache and its triggers, PDF routes and the seed script. Without a test database, 43 of them are skipped.
- Demo data: the weekly report for 7-13 December 2026 equals a separate row-by-row calculation (4 workouts, 53 sets, 27,796.25 kg, 10 PRs, 2,411.8 kcal, 67% adherence; Stage 5 changed two demo lifts, so volume and PRs are slightly different now). The PDFs were opened and read.
- Chrome, with the real backend and a stand-in Supabase on that same Postgres: every page with the demo user and an empty user, weigh-ins, water, kg and lb, ticking sets, PDF download and an unreachable server. Widths 340, 400 and 1280 px.
- **Not checked**: the live Supabase project and the real PostgREST.

## How Stage 3 was checked

- Migration 08 twice, with older plans already in the table, on a throwaway Postgres (PGlite), then all backend tests including the database ones. The AI was always mocked.
- Chrome with in-memory stand-ins for Supabase and the API: onboarding, failed saves, logging, editing, deleting, past days, the AI estimate and the plan page, at 340, 400 and 1280 px.
- **Not checked**: a real Gemini answer, the live Supabase project, and the microphone.

## How Stage 2 was checked

- All migrations, 07 twice, on a throwaway Postgres (PGlite), then the backend tests including `test_workouts_db.py`: PR rules, one active session, templates, pre-fill, duplicate names, and another user's data.
- Chrome, with a stand-in for the Supabase API on that same Postgres: the whole flow above, plus server errors, a lost answer and no network at each kind of save. The stand-in is not the real PostgREST, so repeat the steps above on the live project.

## How Stage 1 was checked

- Backend tests, including RLS and the deletion cascade, on a throwaway Postgres (PGlite). Vitest for units, dates and form rules.
- Chrome, with the real backend and a stand-in Supabase on that same Postgres: every step listed above, a failed save during onboarding, expired and valid reset links, and account deletion.

## How Stage 0 was checked

- Migrations run twice, from the old schema with old data, on a throwaway in-memory Postgres (PGlite), then behaviour and cross-user access checks. They were later applied to the live project through the Supabase connector.
- Backend tests, including database tests against that same Postgres.
- Chrome, with a fake Supabase and the real backend: guards, navigation, sign-out, filters, token check, and the local date at 3:30 a.m. in Karachi.

To test by hand: sign in -> placeholder onboarding -> Today; use every tab; ask the coach a question; then check that `ai_logs` has a row with status `ok`.
