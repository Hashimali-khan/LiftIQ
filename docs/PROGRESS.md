# LiftIQ progress

Source of truth for scope: [LIFTIQ_COMPLETION_SPEC.md](./LIFTIQ_COMPLETION_SPEC.md). Last updated: 18 December 2026.

## Stages

- [x] **Stage 0**: Foundations (verified against the live project on 18 December 2026)
- [x] **Stage 1**: Auth, onboarding, profile, settings (tested against a stand-in Supabase; live checks below still open)
- [x] **Stage 2**: Exercise library and workout tracking (tested against a stand-in Supabase; **migration 07 is not applied to the live project yet**)
- [x] **Stage 3**: Nutrition planner and food logging (tested with mocked AI and a throwaway database; **migration 08 is not applied to the live project yet**)
- [ ] **Stage 4**: Weight, Today, analytics, reports and PDF
- [ ] **Stage 5**: AI coach and insights
- [ ] **Stage 6**: Hardening, deployment, docs
- [ ] **Stage 7**: Final verification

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

- [ ] **Apply migration 07** (`supabase/migrations/20261218000700_workout_tracking.sql`): paste it into the Supabase SQL editor and run it once. Until then, starting a workout says "The database is missing an update (migration 07)". It deletes nothing and is safe to run again.

### Test by hand

1. Exercises: filter by Biceps and by Dumbbell, mark a favourite, create "flat barbell bench press" (it must say it already exists), create one of your own.
2. Workouts -> **Start empty workout**. Add 3 exercises and log several sets, one of them as a warm-up (tap the set number).
3. Refresh in the middle: ticked sets, typed values, notes and the rest countdown are still there.
4. Switch the network off in the browser's dev tools and tick a set: it must show an error and stay unticked.
5. Finish. Compare the volume with your own sum of weight x reps without warm-ups. Save as template.
6. Start the template: the rows are filled with last time's sets and "Last time: ..." is shown.
7. Open the first workout in History, correct a set and check that its volume changes.

## Manual steps after Stage 3

- [ ] **Apply migration 08** (`supabase/migrations/20261218000800_plan_activations.sql`), after 07: paste it into the Supabase SQL editor and run it once. Until then plans and food logging work, but the weekly strip says "The database is missing an update". It deletes nothing and is safe to run again.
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

- [ ] Today, hydration, header "14D" streak (Stage 4)
- [ ] Analytics chart, stat cards and coach feedback (Stage 4)
- [ ] Coach plateau/overload tabs and telemetry cards (Stage 5)
- [x] Desktop dashboard (removed in Stage 0, replaced by the sidebar)
- [x] Profile modal values (removed in Stage 0; `/settings` shows real values)

## Missing

- [x] Onboarding, profile editing, password reset, account deletion (Stage 1)
- [x] Custom exercises, favourites, templates, workout and exercise history (Stage 2)
- [x] Nutrition planner, manual food entry/editing, past days (Stage 3)
- [ ] Real analytics, reports and PDF (Stage 4)
- [ ] Data-grounded coach, overload/plateau rules, weekly AI plan (Stage 5)
- [x] Rate limits, `ai_logs`, root `.env.example`, CI (Stage 0)
- [ ] Deployment config (Stage 6)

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
- **Stage 4, Analytics and Today**: the demo numbers now follow the chosen unit but are still invented.
- **Existing sessions**: the live project has 6 workout sessions without exercises or sets, left by the old save bug. One is still open, so its owner sees "Resume workout" and can delete it there. The others appear in History with 0 exercises.
- **Saving workouts**: a tick, a total or a PR is only ever drawn from rows the database has confirmed. Rows that are not ticked yet, unsaved notes and the rest timer live in `localStorage` (`liftiq:workout:<id>`, `liftiq:rest:<id>`) on that device only.
- **Multi-row writes** are SQL functions in migration 07 (`start_workout`, `save_template`, `reorder_workout_exercises`), so they are saved completely or not at all. Set and template ids are made in the browser, so a retry cannot create a copy.
- **PR flags** are stored when a set is saved. Correcting a past set compares it only with earlier sets and keeps its date. Flags on later sets are never recalculated, after a correction or a deletion.
- **Not used any more**: `workout_sessions.tonnage_kg` and `duration_minutes`. Compute volume from `workout_sets` and duration from `ended_at - started_at`.
- **Forgotten workouts**: finishing more than 3 hours after the last set ends the workout at that last set.
- **RIR** is required for working sets (the Stage 5 coach rules need it) and optional for warm-ups.
- **Offline**: queries and mutations now fail at once with a message instead of waiting silently (`networkMode: 'always'`).
- **Stage 4, Today**: "Start Workout" opens the Workouts tab until the carousel shows real templates. Use `useTemplates`, `useStartWorkout` and `useActiveWorkout`. `services/workout_stats.py` is ready for the analytics routes.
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
- **Stage 4, Today and reports**: use `useFoodDay`, `useFoodWeek`, `useActivePlan`, `sumNutrients` and `services/food_summary.py`. Saving a weigh-in should invalidate `['me', userId]`.
- `common-foods.json` holds typical values written from general knowledge, not from a food database.
- **Stage 4**: add `reportlab` and `matplotlib` to `requirements.txt`.
- **Stage 6, security**: rotate the service-role key, the Gemini key and the database password, and move the project from the legacy `anon`/`service_role` keys to the new publishable/secret API keys. Update every environment afterwards.
- **Pending AI logs**: a row left as `pending` means the server stopped mid-call. It still counts towards the limit.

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
