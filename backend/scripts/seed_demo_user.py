"""Creates a demo account with 8 weeks of workouts, meals and weigh-ins, ending today.

    cd backend
    .venv/bin/python scripts/seed_demo_user.py --confirm

Needs DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (read from backend/.env or the
environment) and the preset exercises of supabase/seed.sql. Running it again replaces the
demo account's data and nothing else: it refuses any account it did not create itself.
"""
import argparse
import json
import random
import secrets
import sys
from dataclasses import asdict
from datetime import date, datetime, time, timedelta
from pathlib import Path
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import Settings  # noqa: E402
from app.core.db import Database  # noqa: E402
from app.schemas.plans import PlanRequest, PlanSnapshot  # noqa: E402
from app.services.nutrition_calc import Person, age_on, baseline_plan  # noqa: E402
from app.services.plan_service import TIPS, Inputs, preview, template_explanation  # noqa: E402

DAYS = 56
BORN = date(1998, 5, 14)
START_KG, GOAL_KG, KG_PER_DAY = 82.4, 76.0, 0.45 / 7
MARK = "liftiq_demo"  # in app_metadata, which only the service-role key can write

# Weekday -> routine. Each exercise: name, sets, first weight, kg added per week, reps.
ROUTINES = {
    0: ("Push A", [("Flat Barbell Bench Press", 4, 70, 1.25, 8), ("Overhead Barbell Press (OHP)", 3, 42.5, 1.25, 8),
                   ("Incline Dumbbell Press", 3, 24, 0.5, 10), ("Cable Triceps Rope Pushdown", 3, 25, 0.75, 12)]),
    1: ("Pull A", [("Barbell Bent-Over Row", 4, 60, 1.25, 8), ("Wide-Grip Lat Pulldown", 3, 55, 1.25, 10),
                   ("Face Pulls", 3, 20, 0.5, 15), ("Standing Barbell Bicep Curl", 3, 27.5, 0.5, 10)]),
    3: ("Legs A", [("Barbell Back Squat", 4, 90, 2.5, 6), ("Barbell Romanian Deadlift (RDL)", 3, 80, 2.5, 8),
                   ("Leg Press (45-degree)", 3, 140, 5, 10), ("Standing Calf Raise", 3, 60, 1.25, 12)]),
    5: ("Upper B", [("Incline Dumbbell Press", 4, 24, 0.5, 10), ("Seated Cable Row", 4, 55, 1.25, 10),
                    ("Standing Dumbbell Lateral Raise", 3, 10, 0.5, 12), ("EZ-Bar Curl", 3, 25, 0.5, 10)]),
}
# The overhead press stops improving here, so the demo has a real plateau to show.
PLATEAU = ("Overhead Barbell Press (OHP)", 3)
# Every set reaches the top of the rep range with reps in reserve, so the coach suggests more weight.
EASY = "Cable Triceps Rope Pushdown"

# name, kcal, protein, carbs, fat, fiber
MENU = {
    "breakfast": [("Anda paratha", 480, 19, 42, 26, 5), ("Oats with milk and banana", 430, 18, 68, 10, 8),
                  ("3 eggs and 2 slices of toast", 410, 25, 30, 20, 4)],
    "lunch": [("Chicken biryani", 650, 35, 78, 21, 4), ("Daal chawal with yogurt", 560, 24, 88, 12, 13),
              ("Chicken karahi with 2 rotis", 680, 46, 52, 31, 8)],
    "dinner": [("Grilled chicken with rice and salad", 590, 52, 60, 14, 6), ("Beef qeema with 2 rotis", 640, 43, 50, 29, 9),
               ("Fish with chapati and vegetables", 520, 42, 46, 18, 9)],
    "snack": [("Whey shake and an apple", 230, 26, 28, 3, 4), ("Greek yogurt with almonds", 260, 21, 14, 14, 3),
              ("Chana chaat", 240, 11, 38, 5, 10)],
}
MEAL_HOURS = {"breakfast": 8, "lunch": 13, "dinner": 20, "snack": 17}

OWN_TABLES = ("workout_sessions", "workout_templates", "food_entries", "weight_entries", "water_entries",
              "nutrition_plans", "favorite_exercises", "reports")


def insert(session: Session, table: str, rows: list[dict]) -> None:
    columns = list(rows[0])
    session.execute(text(f"INSERT INTO public.{table} ({', '.join(columns)}) "
                         f"VALUES ({', '.join(':' + c for c in columns)})"), rows)


def seed(session: Session, user_id: UUID, today: date, tz: str) -> None:
    """Replaces all data of one user. Everything happens in the caller's transaction."""
    rng = random.Random(7)  # the same numbers on every run
    first, zone, me = today - timedelta(days=DAYS - 1), ZoneInfo(tz), {"user_id": user_id}

    def at(day: date, hour: int, minute: int = 0) -> datetime:
        return datetime.combine(day, time(hour, minute), zone)

    for table in OWN_TABLES:
        session.execute(text(f"DELETE FROM public.{table} WHERE user_id = :user_id"), me)

    session.execute(text("""
        INSERT INTO public.profiles (user_id, name, sex, date_of_birth, height_cm, activity_level, unit_pref,
                                     goal_weight_kg, goal, pace_kg_per_week, onboarded_at, updated_at)
        VALUES (:user_id, 'Demo Athlete', 'male', :born, 178, 'moderate', 'kg', :goal_kg, 'fat_loss', 0.5, :joined, now())
        ON CONFLICT (user_id) DO UPDATE SET
            name = excluded.name, sex = excluded.sex, date_of_birth = excluded.date_of_birth,
            height_cm = excluded.height_cm, activity_level = excluded.activity_level, unit_pref = excluded.unit_pref,
            goal_weight_kg = excluded.goal_weight_kg, goal = excluded.goal,
            pace_kg_per_week = excluded.pace_kg_per_week, onboarded_at = excluded.onboarded_at, updated_at = now()"""),
        {**me, "born": BORN, "goal_kg": GOAL_KG, "joined": at(first, 7)})

    plan = seed_plan(session, user_id, first, at(first, 7, 30))
    seed_workouts(session, user_id, first, today, rng, at)

    weigh_ins, meals, water = [], [], []
    for n in range(DAYS):
        day = first + timedelta(days=n)
        if day in (first, today) or rng.random() > 0.2:
            weigh_ins.append({**me, "measured_on": day, "note": "Fasted AM",
                              "weight_kg": round(START_KG - KG_PER_DAY * n + rng.gauss(0, 0.3), 1)})
        water += [{**me, "drank_on": day, "ml": 250} for _ in range(2 if day == today else rng.randint(5, 10))]
        if day != today and rng.random() < 0.1:
            continue  # a day without food logged
        # Today only has breakfast, so there is something left to log in a demo.
        chosen = [(meal, rng.choice(foods)) for meal, foods in MENU.items() if day != today or meal == "breakfast"]
        share = 1.0
        if day != today:
            wanted = plan["calories"] * rng.gauss(1.12 if day.weekday() >= 5 else 1.0, 0.07)
            share = wanted / sum(food[1] for _, food in chosen)
        for meal, (name, *nutrients) in chosen:
            kcal, protein, carbs, fat, fiber = (round(value * share, 1) for value in nutrients)
            meals.append({**me, "eaten_on": day, "meal_type": meal, "name": name, "calories": kcal, "protein_g": protein,
                          "carbs_g": carbs, "fat_g": fat, "fiber_g": fiber, "source": "manual",
                          "created_at": at(day, MEAL_HOURS[meal])})
    insert(session, "weight_entries", weigh_ins)
    insert(session, "food_entries", meals)
    insert(session, "water_entries", water)


def seed_plan(session: Session, user_id: UUID, day: date, created_at: datetime) -> dict:
    """The same calculated baseline the app would have saved on the first day."""
    person = Person("male", age_on(BORN, day), 178, START_KG, "moderate")
    request = PlanRequest(goal="fat_loss", pace_kg_per_week=0.5)
    baseline = preview(Inputs(person, day, GOAL_KG, "kg"), request)
    targets = asdict(baseline_plan(person, request.goal, request.pace_kg_per_week))
    targets.pop("floor_applied")
    snapshot = PlanSnapshot(**asdict(person), weight_measured_on=day, goal_weight_kg=GOAL_KG, baseline=baseline)
    plan = {"id": uuid4(), "user_id": user_id, "goal": request.goal, "pace_kg_per_week": request.pace_kg_per_week,
            **targets, "explanation": template_explanation(request, baseline, "kg"), "tips": json.dumps(TIPS["fat_loss"]),
            "source": "baseline", "inputs_snapshot": snapshot.model_dump_json(), "is_active": True, "created_at": created_at}
    insert(session, "nutrition_plans", [plan])
    session.execute(text("UPDATE public.nutrition_plan_activations SET activated_at = :at WHERE plan_id = :id"),
                    {"at": created_at, "id": plan["id"]})
    return plan


def seed_workouts(session: Session, user_id: UUID, first: date, today: date, rng: random.Random, at) -> None:
    names = sorted({name for _, items in ROUTINES.values() for name, *_ in items})
    ids = dict(session.execute(text("SELECT name, id FROM public.exercises WHERE user_id IS NULL AND name = ANY(:names)"),
                               {"names": names}).all())
    if missing := set(names) - set(ids):
        raise SystemExit(f"Run supabase/seed.sql first. Missing exercises: {', '.join(sorted(missing))}")

    templates, items = {}, []
    for weekday, (name, exercises) in ROUTINES.items():
        templates[weekday] = {"id": uuid4(), "user_id": user_id, "name": name, "created_at": at(first, 7, weekday)}
        items += [{"template_id": templates[weekday]["id"], "user_id": user_id, "exercise_id": ids[exercise],
                   "position": position, "target_sets": sets + (position == 0)}
                  for position, (exercise, sets, *_) in enumerate(exercises)]
    insert(session, "workout_templates", list(templates.values()))
    insert(session, "template_exercises", items)

    sessions, rows, logged, best = [], [], [], {}
    for n in range(DAYS - 1):  # no workout today, so one can be started in a demo
        day, week = first + timedelta(days=n), n // 7
        # Mondays are never skipped: the plateau needs them.
        if day.weekday() not in ROUTINES or (day.weekday() != 0 and rng.random() < 0.1):
            continue
        name, exercises = ROUTINES[day.weekday()]
        clock = at(day, 18, rng.randint(0, 40))
        workout = {"id": uuid4(), "user_id": user_id, "name": name, "template_id": templates[day.weekday()]["id"],
                   "started_at": clock}
        for position, (exercise, sets, start_kg, step, reps) in enumerate(exercises):
            row = {"id": uuid4(), "session_id": workout["id"], "user_id": user_id, "exercise_id": ids[exercise],
                   "position": position, "target_sets": sets + (position == 0)}
            rows.append(row)
            stuck = exercise == PLATEAU[0] and week >= PLATEAU[1]
            progress = PLATEAU[1] if stuck else week
            weight = round((start_kg + step * progress) / 1.25) * 1.25
            plan = [(round(weight * 0.5 / 2.5) * 2.5, 10, None, True)] if position == 0 else []
            for number in range(sets):
                # Reps drop a little on the last sets. The plateau repeats the same sets every week.
                drop = number // 2 if stuck else max(0, number - 1 - rng.randint(0, 1))
                if exercise == EASY:
                    plan.append((weight, reps, 2, False))
                else:
                    plan.append((weight, reps - drop, 1 if number == sets - 1 else 2, False))
            for number, (kg, done, rir, warmup) in enumerate(plan, start=1):
                clock += timedelta(seconds=rng.randint(130, 200))
                e1rm = round(kg * (1 + done / 30), 2)
                top_kg, top_e1rm = best.get(exercise, (0, 0))
                logged.append({"id": uuid4(), "workout_exercise_id": row["id"], "user_id": user_id, "set_number": number,
                               "weight_kg": kg, "reps": done, "rir": rir, "is_warmup": warmup, "completed_at": clock,
                               "is_pr_weight": not warmup and kg > top_kg, "is_pr_e1rm": not warmup and e1rm > top_e1rm})
                if not warmup:
                    best[exercise] = max(kg, top_kg), max(e1rm, top_e1rm)
        sessions.append({**workout, "ended_at": clock + timedelta(minutes=4)})
    insert(session, "workout_sessions", sessions)
    insert(session, "workout_exercises", rows)
    insert(session, "workout_sets", logged)


def find_account(database: Database, email: str) -> UUID | None:
    with database.service_session() as session:
        row = session.execute(text("SELECT id, raw_app_meta_data AS meta FROM auth.users WHERE lower(email) = lower(:email)"),
                              {"email": email}).one_or_none()
    if row and not (row.meta or {}).get(MARK):
        raise SystemExit(f"{email} exists but was not created by this script. Nothing was changed.")
    return row and row.id


def create_account(settings: Settings, email: str, password: str) -> None:
    key = settings.supabase_service_role_key.get_secret_value()
    if not settings.supabase_url or not key:
        raise SystemExit("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to create the demo account.")
    response = httpx.post(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users", timeout=20,
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
        json={"email": email, "password": password, "email_confirm": True,
              "user_metadata": {"name": "Demo Athlete"}, "app_metadata": {MARK: True}})
    if not response.is_success:
        raise SystemExit(f"Supabase did not create the account (HTTP {response.status_code}).")


def main(argv: list[str] | None = None, settings: Settings | None = None) -> None:
    parser = argparse.ArgumentParser(description="Create or refresh the LiftIQ demo account.")
    parser.add_argument("--confirm", action="store_true", help="required: this writes to the database in DATABASE_URL")
    parser.add_argument("--email", default="demo@liftiq.example")
    parser.add_argument("--password", help="for a new account. Default: a random one, printed once")
    parser.add_argument("--tz", default="Asia/Karachi", help="time zone of the demo user")
    args = parser.parse_args(argv)

    settings = settings or Settings()
    url = settings.database_url.get_secret_value()
    if not url:
        raise SystemExit("DATABASE_URL is not set. Nothing was changed.")
    database = Database(url)
    if not args.confirm:
        raise SystemExit(f"This would write demo data to {database.engine.url.host}. "
                         "Run it again with --confirm to do that. Nothing was changed.")

    user_id = find_account(database, args.email)
    if user_id is None:
        password = args.password or secrets.token_urlsafe(12)
        create_account(settings, args.email, password)
        user_id = find_account(database, args.email)
        if user_id is None:
            raise SystemExit("The account was created, but not in this database. "
                             "Do DATABASE_URL and SUPABASE_URL belong to the same project?")
        print(f"Created {args.email} with the password {password}")
    with database.service_session() as session:
        seed(session, user_id, datetime.now(ZoneInfo(args.tz)).date(), args.tz)
    print(f"{args.email} now has {DAYS} days of demo data.")


if __name__ == "__main__":
    main()
