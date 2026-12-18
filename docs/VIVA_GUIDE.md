# LiftIQ: viva guide

How the project works, why it was built this way, and what to say about it. Setup and deployment are in the [README](../README.md).

Contents: [1 Summary](#1-the-project-in-one-minute) · [2 Architecture](#2-architecture) · [3 Security](#3-security) · [4 Formulas](#4-formulas) · [5 AI](#5-the-ai-pipeline) · [6 Modules](#6-module-by-module) · [7 Database](#7-database) · [8 Speed](#8-speed) · [9 Tests](#9-tests) · [10 Differences from the proposal](#10-differences-from-the-proposal) · [11 Limitations](#11-known-limitations) · [12 Demo](#12-demo-script) · [13 Questions](#13-likely-questions)

## 1. The project in one minute

LiftIQ is a web app for people who train. They log workouts, food and body weight. The app calculates a nutrition plan, shows trends, finds plateaus, suggests the next weights, and writes weekly and monthly reports. An AI coach answers questions with the user's own data.

The main idea is **compute in code, explain with AI**. A language model can state a wrong number convincingly, so it never decides one. Python and SQL calculate. The AI writes the sentences, and its answer is checked before anyone sees it. Without the AI, the app still works.

## 2. Architecture

```
 React app ----- sign in, simple reads and writes -----> Supabase (Auth + PostgreSQL)
     |                                                        ^
     |  /api/*  with the access token                         | SQL as the signed-in user
     v                                                        |
 FastAPI: check token -> calculate -> ask AI -> check answer -+
                                        |
                                        v
                                  Gemini or Grok
```

| Part | Job |
|---|---|
| React (`src/`) | Screens and forms. Logs sets, food and weight directly in Supabase. |
| Supabase | Accounts, passwords, emails, tokens, the database and its access rules. |
| FastAPI (`backend/app/`) | Everything that needs calculation across many rows, a secret key or the AI. |
| AI provider | Wording only. Called from one file, `services/ai_service.py`. |

**Inside the backend** a request passes through three layers. `routers/` reads the request and checks its types. `services/` contains the logic. `core/` contains sign-in, database, limits and errors.

**Why Supabase and FastAPI together?**

- Saving a set is one row. Sending it through our own server would add code and delay without adding safety, because the database itself checks who owns the row.
- Reports, formulas, PDFs and the AI need Python, secret keys and tests. They belong on a server we control.
- Supabase gives us tested sign-in, password reset and email confirmation. Writing that ourselves would be the riskiest part of the project.

**Example: the user ticks a set.** The app calls the database function `log_workout_set`. The function checks that the workout belongs to the user, compares the set with earlier ones, saves it and returns the PR flags. Only then does the tick turn green. If it fails, the set stays unticked and shows the reason.

## 3. Security

**Checking the token.** Supabase signs each access token with its private key. FastAPI downloads the matching public key from Supabase (JWKS) and checks the signature, expiry, audience (`authenticated`) and issuer. The user id comes only from this token, never from the request body. A public key can check tokens but cannot create them, so our server holds nothing that could forge one. Old projects that use a shared HS256 secret still work through `SUPABASE_JWT_SECRET`. Each algorithm has a fixed key type, so an attacker cannot have a token checked with the wrong kind of key.

**Row level security (RLS).** Every table has rules inside PostgreSQL, for example "you can see a row only if `user_id` is your id". They apply to every query, also when someone takes the public key from the browser and calls Supabase directly.

**Switching the role in the backend.** The backend connects as a powerful database user, which would skip RLS. So `user_session()` in `core/db.py` runs these two commands first in each transaction:

```sql
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub": "<user id>", ...}', true);
```

From then on RLS applies to the backend too. `LOCAL` limits it to this transaction, so nothing leaks to the next request on the same connection. The queries also filter by `user_id`. These are two locks: forgetting one does not open the door.

`service_session()` skips RLS. It is used only for rows that users may read but not write: plans, reports, AI logs and coach notes. Otherwise a user could write a fake "AI" plan.

**Other protection**

| Risk | Answer |
|---|---|
| Asking for another user's id | 404, the same as an id that does not exist. One test per router. |
| High AI cost | 10 AI requests per hour and 50 per day for each user, counted in `ai_logs` with a lock, so parallel requests cannot pass. |
| Secrets in the browser | Only the public Supabase key is there. Service-role and AI keys are only on the server. |
| Harmful text from the AI or a user (XSS) | React shows it as plain text. `dangerouslySetInnerHTML` is not used. |
| Orders hidden in data (prompt injection) | User data is sent as data, the prompt says never to follow it, and the answer is checked. |
| Scripts from other sites, framing | Content Security Policy and other security headers on both servers. |
| Large requests, error details | Limit of 128 KB. Errors have one format and never contain internals. |

## 4. Formulas

All of them are pure functions with tests against values calculated by hand.

### Nutrition plan (`services/nutrition_calc.py`)

| Step | Formula |
|---|---|
| BMR (Mifflin-St Jeor) | 10 × kg + 6.25 × cm − 5 × age, then + 5 for men or − 161 for women |
| TDEE | BMR × activity: 1.2, 1.375, 1.55, 1.725 or 1.9 |
| Goal | pace × 7700 ÷ 7 kcal per day, subtracted for fat loss and added for muscle gain. Maintain: 0. Recomp: − 10% of TDEE |
| Minimum | 1200 kcal for women, 1500 kcal for men |
| Protein | 2.0 g per kg for fat loss and recomp, otherwise 1.8. At most 35% of calories |
| Fat | 0.8 g per kg for fat loss and recomp, otherwise 1.0. Between 20% and 35% of calories |
| Carbs | the remaining calories ÷ 4 |
| Fiber | 14 g per 1000 kcal |

**Example:** man, 30 years, 180 cm, 80 kg, moderately active, losing 0.5 kg per week.

- BMR = 800 + 1125 − 150 + 5 = **1780**
- TDEE = 1780 × 1.55 = **2759**
- Target = 2759 − 0.5 × 7700 ÷ 7 = 2759 − 550 = **2209 kcal**
- Protein = 2 × 80 = **160 g**, fat = 0.8 × 80 = **64 g**
- Carbs = (2209 − 640 − 576) ÷ 4 = **248 g**, fiber = **31 g**

The end-to-end test uses exactly this person.

### Training

| Value | Formula |
|---|---|
| Volume | sum of weight × reps of working sets. Warm-ups never count |
| Estimated one-rep max (Epley) | weight × (1 + reps ÷ 30), only for 1 to 12 reps. Example: 100 kg × 6 = 120 kg |
| Personal record | a working set that beats all earlier ones of that exercise in weight or in estimated 1RM. The first one counts |
| Volume change | (this period − period before) ÷ period before × 100 |
| Tonnage ring on Today | today's volume ÷ average of the last 4 workouts, at most 100% |

### Weight, food and streaks

| Value | Formula |
|---|---|
| 7-day average | mean of the weigh-ins in the 7 days up to that day. Missing days are skipped |
| Goal progress | (start − now) ÷ (start − goal) × 100, between 0 and 100. Start = goal gives 100 |
| Rate per week | change of the 7-day average over at most 28 days, as kg per 7 days. Needs at least 7 days |
| Adherence | days within 10% of the target ÷ days with food and a target. Days without entries are not judged |
| Streak | days in a row with a workout, a meal or a weigh-in |
| Water guide | 35 ml per kg. A rule of thumb, and labelled as one |

### Coach rules (`coach_config.py`, `services/coach_rules.py`)

- **Next weight (double progression, 8 to 12 reps).** All working sets reached 12 reps with at least 2 reps in reserve: add one plate step and start again at 8 reps. Otherwise: same weight, one more rep. If one plate step is more than 10% of the weight, add a rep instead. After more than 28 days without the exercise, repeat the last workout.
- **Strength plateau.** The best estimated 1RM rose less than 1% over at least 4 workouts and at least 21 days, within the last 56 days. The advice includes a lighter week with 10% less weight.
- **Weight plateau.** The goal is to lose or gain, but the 7-day average moved less than 0.2 kg in about 21 days, with at least 4 weigh-ins.

## 5. The AI pipeline

Every AI feature uses `ask_json()` in `services/ai_service.py`:

1. **Limit.** Write a row to `ai_logs` first. Too many requests give 429.
2. **Facts.** Calculate the numbers and send them as JSON with a prompt from `app/prompts/`. Email, password and token are never sent.
3. **Call** with a time limit. One more try after a timeout or a server error.
4. **Check the shape.** Pydantic refuses wrong types, missing fields and values out of range.
5. **Check the content.** Plans must pass the limits below. Notes and summaries may contain only numbers that were in the data. No answer may repeat the prompt.
6. **One correction.** A refused answer goes back once with the reason.
7. **Fallback** if it still fails, then log status, time and tokens.

An AI plan is accepted only if its calories are within 10% of the calculated plan and not below the minimum, its macros add up to the calories within 5%, protein is within 10%, fat supplies 20 to 35%, and fiber is within 25%.

| Feature | Without the AI |
|---|---|
| Nutrition plan | the calculated plan with a standard text, marked "Baseline" |
| Overload and plateau notes | the rule's own sentence. Target and advice are the same |
| Report summary | the report without a summary |
| Meal estimate, chat, weekly plan | an error message. Food and routines can be entered by hand |

The provider is a setting (`AI_PROVIDER`), and so is the model name. Tests and the end-to-end test use a fixed answer instead (`mock`), which the backend accepts only together with a local Supabase.

## 6. Module by module

| Module | Frontend | Backend and database |
|---|---|---|
| **1 Account** | `AuthScreen`, `OnboardingPage`, `SettingsPage`, `ResetPasswordPage` | Supabase Auth, `profiles`, `GET/DELETE /me` |
| **2 Nutrition plan** | `NutritionPlanPage`, `GoalPicker`, `PlanCard` | `plan_service`, `nutrition_calc`, `nutrition_plans`, `nutrition_plan_activations` |
| **3 Exercises** | `ExercisesPage`, `ExerciseBrowser` | `exercises` (100 presets and your own), `favorite_exercises` |
| **4 Workouts** | `WorkoutsScreen`, `LiveLogger`, `HistoryList` | `workout_sessions` -> `workout_exercises` -> `workout_sets`, templates, SQL functions |
| **5 Food** | `NutritionScreen`, `FoodDialog`, `MealEstimator` | `food_entries`, `GET /food/summary`, `POST /food/estimate` |
| **6 Weight and analytics** | `AnalyticsScreen` with 4 tabs | `weight_trend`, `/weights/trend`, `/analytics/*` |
| **7 Reports** | `ReportsPage` | `report_builder`, `report_summary`, `pdf_report`, `reports` |
| **8 Coach** | `CoachScreen` with 4 tabs | `coach_rules`, `coach_data`, `coach_service`, `coach_notes` |
| **Today** | `TodayScreen` | `/reports/dashboard`, `water_entries` |

Details worth knowing:

- **Workouts.** Only one workout can be open per user; a unique index enforces it. Values that are typed but not ticked, and the rest timer, are kept in the browser, so a reload loses nothing. The rest timer stores its end time, so it stays correct when the phone sleeps.
- **Plans.** Each plan stores the inputs it was made from. A trigger records when a plan became active, so a past day is compared with the target of that day.
- **Reports.** One SQL query per metric covers the period, the period before and all days in it. Finished periods are stored. Triggers delete a stored report when something in its period is edited. The current period is always calculated again.
- **Units and dates.** The database stores only kg; pounds are converted on screen. A day is the user's local day. Using UTC would put a meal at 3 a.m. in Pakistan on the day before.

## 7. Database

16 tables, all with RLS:

```
auth.users
 ├─ profiles
 ├─ exercises (own ones) ── favorite_exercises
 ├─ workout_sessions ── workout_exercises ── workout_sets
 ├─ workout_templates ── template_exercises
 ├─ food_entries, water_entries, weight_entries
 ├─ nutrition_plans ── nutrition_plan_activations
 ├─ reports
 └─ coach_notes, ai_logs      (backend only: no rule allows the browser to read them)
```

Deleting a user in Supabase Auth deletes all their rows (`ON DELETE CASCADE`).

Internal functions, such as the trigger that creates a profile, cannot be called through the API (migration 11).

Operations that write several rows are SQL functions (`start_workout`, `finish_workout`, `save_template`, `reorder_workout_exercises`). They are saved completely or not at all.

## 8. Speed

**Frontend.** Each page is its own file, loaded when it is opened. The single JavaScript file of 1,634 kB became about 550 kB for the first visit (about 160 kB compressed). The chart library (449 kB) loads only with pages that draw charts.

**Database.** Measured with `EXPLAIN ANALYZE` on a local database with 151 copies of the demo user (60,249 sets, 29,143 food entries). Monthly report, as the signed-in user, with RLS:

| Query | Time | Main index |
|---|---|---|
| Training totals | 3.9 ms | `idx_workout_sessions_user_date`, `idx_workout_sets_exercise` |
| Volume by muscle | 3.5 ms (31 ms the first time) | the same |
| Food and adherence | 0.5 ms | `idx_food_entries_user_date` |
| Weight | 0.2 ms | `idx_weight_entries_user_date` |
| Best streak | 0.8 ms | all of the above |
| Best sets of one exercise | 0.7 ms | `idx_workout_exercises_exercise` |
| Exercise list for the 1RM tab | 5.4 ms | reads whole tables |

PostgreSQL still reads `workout_exercises` completely in some of them, because that is faster for a table of this size.

## 9. Tests

| Kind | What it checks |
|---|---|
| pytest | Formulas against hand calculations, every route without a token, AI failures, limits, PDF |
| pytest with a database | RLS on every table, other users' data, PR rules, triggers, planned indexes |
| Vitest | Units, dates, form rules and calculations in the browser |
| Playwright | Register, onboarding, plan, workout, meal, weight, weekly report and PDF in real Chrome, with the real backend and a local Supabase |

The browser test runs with the security headers of production and fails on any error in the console.

## 10. Differences from the proposal

| Proposal | Built | Why |
|---|---|---|
| Next.js | React with Vite | Everything is behind a sign-in, so server rendering and search engines bring no benefit. A static site is simpler and free to host. |
| Neon with our own JWT sign-in | Supabase | PostgreSQL in both cases. Supabase adds tested sign-in, password reset and RLS that knows the user. Our own password code would be a risk. |
| Grok | Gemini or Grok, by setting | Gemini could be used and tested during the project. One adapter per provider avoids depending on one company. |
| WeasyPrint as an option for PDFs | ReportLab with matplotlib | Needs no system libraries on the server. |
| Offline queue for entries | The app opens offline, but saving needs a connection | Merging offline changes correctly is a project of its own. The app says clearly that nothing was saved. |

The original plan is in [`liftiq_architecture_implementation_plan.md`](../liftiq_architecture_implementation_plan.md).

## 11. Known limitations

- Formulas are estimates for average adults. The app is not medical advice, and AI meal estimates can be clearly wrong. The user sees and edits them before saving.
- The number check covers notes and summaries, not the chat. General advice contains numbers that are not in the user's data.
- The number check finds invented numbers. It does not notice a correct number in a wrong sentence.
- PR flags are set when a set is saved. Correcting or deleting an older set does not change later flags.
- Bodyweight exercises without added weight have no volume and no estimated 1RM, so no plateau is found for them.
- The values in the list of common foods are typical values, not from a food database. There is no barcode scanner and no wearable support.
- Saving needs a connection. Icons and fonts come from Google, so they may be missing offline.
- Supabase Auth can refuse passwords that appear in known data leaks (leaked-password protection), but that setting is not available on the free plan. The app requires 8 characters and nothing more.
- Voice input works only in browsers with speech recognition, such as Chrome.
- On Render's free plan the backend sleeps when unused, and the first request can take a minute.

## 12. Demo script

About 8 minutes with the demo account. Preparation and a click list are in [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md).

1. **Today.** "Every number here comes from the database. There is no sample data."
2. **Workouts.** Start a routine. Show last time's values and the suggestion. Tick a set, reload the page, and the set is still there. Finish.
3. **Nutrition.** Log a food. Estimate a meal with the AI, change a value, then save. "The AI proposes, the user decides."
4. **Plan.** Change the goal. Explain BMR, TDEE and the badge "AI" or "Baseline".
5. **Analytics.** Weight with the 7-day average, then 1RM strength.
6. **Reports.** Open last week, show the summary and the PDF.
7. **Coach.** Show the overhead press plateau and its rule. Ask "How is my training going?".
8. **Close.** Compute in code, explain with AI. Two locks on every row.

## 13. Likely questions

**Why not let the AI calculate the plan?**
It can make arithmetic mistakes and gives different answers to the same question. Our formula is repeatable and tested. The AI may adjust the plan slightly, and only within limits checked by code.

**What happens if the AI is down during the demo?**
Plans, suggestions, plateaus and reports still work with calculated values and standard texts. Only chat, meal estimate and weekly plan show an error.

**The public Supabase key is visible in the browser. Is that a problem?**
No. It only identifies the project. RLS decides what a user can see, and without a sign-in no row is returned. A test checks this for every table. The service-role key would be a problem, so it is only on the server.

**What is the difference between authentication and authorisation here?**
Authentication is "who are you": Supabase signs the token and FastAPI checks it. Authorisation is "what may you see": RLS and the `user_id` filter.

**Why both RLS and `WHERE user_id = ...`?**
If a developer forgets the filter, RLS still protects the row. If a rule is wrong, the filter still protects it. The filter also lets PostgreSQL use the index.

**Why `SET LOCAL` and not `SET`?**
Connections are shared between requests. `SET` would stay on the connection, and the next user could inherit it. `SET LOCAL` ends with the transaction.

**Why 404 and not 403 for another user's data?**
403 would confirm that the id exists.

**How do you prevent SQL injection?**
Values are always sent as parameters, never put into the SQL text. The parts that are joined together are constants in our code.

**Why Mifflin-St Jeor?**
It is a widely recommended formula for healthy adults and needs only weight, height, age and sex. Katch-McArdle needs the body fat percentage, which we do not have.

**Where does 7700 come from?**
It is the common estimate for the energy in 1 kg of body fat. Real weight loss slows down over time, so the app suggests a new plan when the weight has changed by 2 kg.

**Why Epley, and why only up to 12 reps?**
It is simple and well known. With many reps, endurance matters more than strength, and the estimate becomes unreliable.

**How do you detect a plateau without false alarms?**
With two conditions: at least 4 workouts and at least 3 weeks. Someone who trains a lift twice a week is not judged after 10 days.

**What is the hardest bug you fixed?**
The app said "Session Recorded!" although the sets were never saved, because errors were only written to the console. Now the tick appears only after the database confirms the set.

**Why do you use a moving average for weight?**
Body weight changes by a kilogram or more from day to day because of water and food. The average shows the real trend.

**Why are finished reports stored?**
They no longer change, so calculating them again is waste, and the AI summary is paid for only once. If the user edits an old entry, a trigger deletes the stored report.

**What does TanStack Query do?**
It loads, caches and refreshes server data. After a change, the app marks the affected data as out of date, so every screen shows the new value.

**How does the app handle two AI requests at the same moment?**
The limit check takes a lock for that user in PostgreSQL. The second request waits, then counts the first one.

**Could you replace Gemini tomorrow?**
Yes. Set `AI_PROVIDER=grok` with its key and model. No other code changes, because only one file talks to a provider.

**How would it scale?**
FastAPI keeps no user data in memory, so more copies can run side by side. The database is the limit. Its queries use indexes, and finished reports are stored.

**What would you add next?**
An offline queue for sets, a real food database, and a recalculation of PR flags after corrections.
