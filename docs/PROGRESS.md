# LiftIQ progress

Source of truth for scope: [LIFTIQ_COMPLETION_SPEC.md](./LIFTIQ_COMPLETION_SPEC.md). Last updated: 18 December 2026.

## Stages

- [x] **Stage 0**: Foundations (verified against the live project on 18 December 2026)
- [ ] **Stage 1**: Auth, onboarding, profile, settings
- [ ] **Stage 2**: Exercise library and workout tracking
- [ ] **Stage 3**: Nutrition planner and food logging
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

## Broken (spec A2)

- [ ] Default template sets fail to save while the UI says "Session Recorded!"; errors swallowed in `workoutService.ts` (Stage 2)
- [ ] Every routine starts the same hard-coded Push workout with two sets ticked (Stage 2)
- [ ] Unticking a set does not delete it (Stage 2)
- [x] "Arms" filter empty; muscle groups did not match the vocabulary (Stage 0; needs migration 02)
- [ ] Quick Log saves nothing; hard-coded day ribbon; AI meals always "snack"; deleting an item deletes the meal; hard-coded fat/fiber (Stage 3)
- [x] First working set was never a PR (Stage 0; needs migration 05)
- [ ] Rest timer drifts when the tab sleeps (Stage 2)
- [x] AI routes unauthenticated and unlimited (Stage 0)

## Demo-only or fake

- [ ] Today, hydration, header "14D" streak (Stage 4)
- [ ] Analytics chart, stat cards and coach feedback (Stage 4)
- [ ] Coach plateau/overload tabs and telemetry cards (Stage 5)
- [x] Desktop dashboard (removed in Stage 0, replaced by the sidebar)
- [x] Profile modal values (removed in Stage 0; `/settings` shows real values)

## Missing

- [ ] Onboarding, profile editing, password reset, account deletion (Stage 1)
- [ ] Custom exercises, favourites, templates, workout and exercise history (Stage 2)
- [ ] Nutrition planner, manual food entry/editing, past days (Stage 3)
- [ ] Real analytics, reports and PDF (Stage 4)
- [ ] Data-grounded coach, overload/plateau rules, weekly AI plan (Stage 5)
- [x] Rate limits, `ai_logs`, root `.env.example`, CI (Stage 0)
- [ ] Deployment config (Stage 6)

## Decisions and notes for later stages

- **Migration names** use 14-digit timestamps. The Supabase CLI treats the leading digits as a unique version, so several `20261217_0X` files would collide.
- **Reports period** is `week` or `month` everywhere.
- **PR function**: also closes a hole where a user could overwrite another user's set by id. Deleting a set does not recalculate PR flags on later sets.
- **Migration 05 closes abandoned sessions**: each user keeps only the newest open one. Nothing is deleted.
- **Stage 1**: remove `skipOnboarding` from `RouteGuards.tsx` with the placeholder page. `/reset-password` is a placeholder.
- **Stage 2, existing data**: the live project has 6 workout sessions with no exercises or sets, left by the save bug. One is still open, so its owner will be offered it as a session to resume. Let the user delete sessions from the UI; do not clean them up silently.
- **Stage 2**: `startDbWorkoutSession` continues an already-open session (the new unique index allows only one). `/workouts/active` is temporary until real ids exist. The finish dialog still shows an invented "burnt" value. e1RM should only be shown for 1-12 reps; the RPC returns it for any rep count.
- **Stage 3**: the estimate route is already `POST /api/v1/food/estimate {text}`. Add the 3000 kcal per-item check through `ask_json(check=...)`. The plan baseline goes through `ask_json(fallback=...)`.
- **Stage 4**: add `reportlab` and `matplotlib` to `requirements.txt`.
- **Stage 6, security**: rotate the service-role key, the Gemini key and the database password, and move the project from the legacy `anon`/`service_role` keys to the new publishable/secret API keys. Update every environment afterwards.
- **Pending AI logs**: a row left as `pending` means the server stopped mid-call. It still counts towards the limit.

## How Stage 0 was checked

- Migrations run twice, from the old schema with old data, on a throwaway in-memory Postgres (PGlite), then behaviour and cross-user access checks. They were later applied to the live project through the Supabase connector.
- Backend tests, including database tests against that same Postgres.
- Chrome, with a fake Supabase and the real backend: guards, navigation, sign-out, filters, token check, and the local date at 3:30 a.m. in Karachi.

To test by hand: sign in -> placeholder onboarding -> Today; use every tab; ask the coach a question; then check that `ai_logs` has a row with status `ok`.
