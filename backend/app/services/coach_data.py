"""Loads what the coach knows about a user. Queries only; the decisions are in coach_rules.py."""
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from itertools import groupby
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session as DbSession

from app import coach_config as cfg
from app.core.auth import CurrentUser
from app.core.errors import AppError
from app.core.local_date import local_today
from app.schemas.coach import Lift
from app.services.coach_rules import Session, WorkSet
from app.services.report_builder import FOOD, Bucket, rows
from app.services.units import Units
from app.services.weight_trend import Point, moving_average
from app.services.workout_stats import best_e1rm_kg, top_set

PROFILE = text("SELECT unit_pref, plate_step_kg, goal, pace_kg_per_week, goal_weight_kg "
               "FROM public.profiles WHERE user_id = :me")
VISIBLE = text("SELECT count(*) FROM public.exercises "
               "WHERE id = ANY(CAST(:ids AS uuid[])) AND (user_id IS NULL OR user_id = :me)")
# Working sets of the latest finished workouts of each exercise, oldest first.
HISTORY = text("""
    WITH ranked AS (
        SELECT we.exercise_id, s.id AS session_id, s.started_at, CAST(s.started_at AT TIME ZONE :tz AS date) AS day,
               ws.weight_kg, ws.reps, ws.rir, we.position, ws.set_number,
               dense_rank() OVER (PARTITION BY we.exercise_id ORDER BY s.started_at DESC, s.id DESC) AS age
        FROM public.workout_sessions s
        JOIN public.workout_exercises we ON we.session_id = s.id AND we.user_id = :me
        JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE
        WHERE s.user_id = :me AND s.ended_at IS NOT NULL
          AND (CAST(:ids AS uuid[]) IS NULL OR we.exercise_id = ANY(CAST(:ids AS uuid[])))
    )
    SELECT r.*, e.name FROM ranked r JOIN public.exercises e ON e.id = r.exercise_id
    WHERE r.age <= :sessions
    ORDER BY r.exercise_id, r.started_at, r.session_id, r.position, r.set_number""")
WEIGHTS = text("SELECT measured_on, weight_kg FROM public.weight_entries "
               "WHERE user_id = :me AND measured_on <= :today ORDER BY measured_on")
PLAN = text("SELECT goal, calories, protein_g, carbs_g, fat_g, fiber_g, tdee FROM public.nutrition_plans "
            "WHERE user_id = :me AND is_active")
WORKOUTS = text("""
    WITH latest AS (
        SELECT s.id, s.name, s.started_at, s.ended_at FROM public.workout_sessions s
        WHERE s.user_id = :me AND s.ended_at IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.workout_exercises we JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id
            WHERE we.session_id = s.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE)
        ORDER BY s.started_at DESC LIMIT :workouts
    )
    SELECT l.id, l.name, CAST(l.started_at AT TIME ZONE :tz AS date) AS day, l.started_at, l.ended_at,
           e.name AS exercise, count(*) AS sets, sum(ws.weight_kg * ws.reps) AS volume_kg,
           (array_agg(ws.weight_kg ORDER BY ws.weight_kg DESC, ws.reps DESC))[1] AS top_weight_kg,
           (array_agg(ws.reps ORDER BY ws.weight_kg DESC, ws.reps DESC))[1] AS top_reps
    FROM latest l
    JOIN public.workout_exercises we ON we.session_id = l.id AND we.user_id = :me
    JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE
    JOIN public.exercises e ON e.id = we.exercise_id
    GROUP BY l.id, l.name, l.started_at, l.ended_at, e.id, e.name
    ORDER BY l.started_at DESC, l.id, min(we.position)""")


@dataclass(frozen=True)
class Person:
    unit: str
    plate_step_kg: float
    goal: str | None
    pace_kg_per_week: float | None
    goal_weight_kg: float | None


@dataclass(frozen=True)
class Trained:
    id: UUID
    name: str
    sessions: list[Session]  # oldest first, never empty

    @property
    def last(self) -> Session:
        return self.sessions[-1]

    def lift(self) -> Lift:
        top = top_set(self.last.sets)
        history = [(s.day, best_e1rm_kg(s.sets)) for s in self.sessions]
        return Lift(
            exercise_id=self.id, exercise_name=self.name, date=self.last.day, top_weight_kg=top.weight_kg,
            top_reps=top.reps, working_sets=len(self.last.sets), best_e1rm_kg=best_e1rm_kg(self.last.sets) or None,
            history=[{"date": day, "e1rm_kg": e1rm} for day, e1rm in history if e1rm])


def set_text(units: Units, weight_kg: float, reps: int) -> str:
    """'82.5 kg × 8', as in the app."""
    return f"{units.load(weight_kg)} × {reps}"


def load_person(session: DbSession, user: CurrentUser) -> Person:
    row = session.execute(PROFILE, {"me": user.id}).one_or_none()
    if row is None:
        return Person("kg", 2.5, None, None, None)
    optional = [None if value is None else float(value) for value in (row.pace_kg_per_week, row.goal_weight_kg)]
    return Person(row.unit_pref or "kg", float(row.plate_step_kg or 2.5), row.goal, *optional)


def load_trained(session: DbSession, user: CurrentUser, tz: str, ids: Sequence[UUID] | None = None) -> list[Trained]:
    """The given exercises, or the ones trained recently. The last trained one comes first."""
    today = local_today(session, tz)
    if ids:
        asked = {"me": user.id, "ids": [str(i) for i in set(ids)]}
        if session.execute(VISIBLE, asked).scalar_one() != len(set(ids)):
            raise AppError("not_found", "This exercise does not exist.", 404)
    found = session.execute(HISTORY, {"me": user.id, "tz": tz, "sessions": cfg.HISTORY_SESSIONS,
                                      "ids": [str(i) for i in ids] if ids else None}).all()
    trained = []
    for (exercise_id, name), sets in groupby(found, key=lambda row: (row.exercise_id, row.name)):
        sessions = [Session(day, [WorkSet(float(s.weight_kg), s.reps, s.rir) for s in group])
                    for (_, day), group in groupby(sets, key=lambda row: (row.session_id, row.day))]
        trained.append(Trained(exercise_id, name, sessions))
    trained.sort(key=lambda t: (-t.last.day.toordinal(), t.name))
    if ids:
        return trained
    return [t for t in trained if (today - t.last.day).days <= cfg.RECENT_DAYS][:cfg.MAX_EXERCISES]


def load_weight_points(session: DbSession, user: CurrentUser, today: date) -> list[Point]:
    return moving_average([(day, float(kg)) for day, kg in session.execute(WEIGHTS, {"me": user.id, "today": today})])


def load_food(session: DbSession, user: CurrentUser, tz: str, today: date, days: int) -> dict:
    """Averages of the last full days. Today is not over, so it would pull the average down."""
    found = rows(session, FOOD, user, tz, [Bucket(today - timedelta(days=days), today - timedelta(days=1))])[0]
    return {key: None if value is None else float(value) if key.startswith("avg") else value
            for key, value in found.items()}


def load_plan(session: DbSession, user: CurrentUser) -> dict | None:
    row = session.execute(PLAN, {"me": user.id}).mappings().one_or_none()
    return dict(row) if row else None


def recent_workouts(session: DbSession, user: CurrentUser, tz: str, units: Units) -> list[dict]:
    """The last workouts as short texts for the chat."""
    found = session.execute(WORKOUTS, {"me": user.id, "tz": tz, "workouts": cfg.CHAT_WORKOUTS}).all()
    workouts = []
    for _, group in groupby(found, key=lambda row: row.id):
        items = list(group)
        first = items[0]
        workouts.append({
            "name": first.name, "date": first.day.isoformat(),
            "minutes": round((first.ended_at - first.started_at).total_seconds() / 60),
            "volume": units.text(float(sum(i.volume_kg for i in items)), 0),
            "exercises": [f"{i.exercise}: {i.sets} working sets, top set "
                          f"{set_text(units, float(i.top_weight_kg), i.top_reps)}" for i in items]})
    return workouts
