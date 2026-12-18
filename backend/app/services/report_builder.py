"""Weekly and monthly reports.

Every metric is one grouped SQL query over a list of "buckets" (first day, last day). The
period, the period before it and its parts (the days of a week, the weeks of a month) are
all buckets, so one query answers all of them and they can never be counted differently.

Rules: a workout belongs to the local day it started on and counts once it has a set;
warm-ups never count towards sets, volume or PRs; a PR is a set that was a record in weight
or in estimated 1RM when it was saved.
"""
from collections.abc import Sequence
from datetime import date, timedelta
from typing import NamedTuple

from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.errors import AppError
from app.core.local_date import local_today
from app.schemas.reports import MuscleVolume, Period, Report, ReportMetrics, ReportSummary, Totals
from app.services.nutrition_calc import TOLERANCE, share_percent

EARLIEST = date(2000, 1, 1)


class Bucket(NamedTuple):
    start: date
    end: date


BUCKETS = """
    buckets AS (
        SELECT first_day, last_day, n FROM
        unnest(CAST(:starts AS date[]), CAST(:ends AS date[])) WITH ORDINALITY AS b(first_day, last_day, n)
    )"""

# Days with at least one workout, meal or weigh-in.
LOGGED_DAYS = """
    logged AS (
        SELECT eaten_on AS day FROM public.food_entries WHERE user_id = :me
        UNION SELECT measured_on FROM public.weight_entries WHERE user_id = :me
        UNION SELECT CAST(s.started_at AT TIME ZONE :tz AS date) FROM public.workout_sessions s
        WHERE s.user_id = :me AND EXISTS (
            SELECT 1 FROM public.workout_exercises we JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id
            WHERE we.session_id = s.id AND ws.user_id = :me)
    )"""

# Comparing started_at with the two midnights, instead of converting it, keeps the index usable.
SETS_OF_BUCKET = """
    (public.workout_sessions s
     JOIN public.workout_exercises we ON we.session_id = s.id AND we.user_id = :me
     JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me)
    ON s.user_id = :me
       AND s.started_at >= CAST(b.first_day AS timestamp) AT TIME ZONE :tz
       AND s.started_at < CAST(b.last_day + 1 AS timestamp) AT TIME ZONE :tz"""

TRAINING = text(f"""
    WITH {BUCKETS}
    SELECT count(DISTINCT s.id) AS sessions,
           count(ws.id) FILTER (WHERE ws.is_warmup IS NOT TRUE) AS working_sets,
           coalesce(sum(ws.weight_kg * ws.reps) FILTER (WHERE ws.is_warmup IS NOT TRUE), 0) AS volume_kg,
           count(ws.id) FILTER (WHERE ws.is_pr_weight OR ws.is_pr_e1rm) AS prs
    FROM buckets b LEFT JOIN {SETS_OF_BUCKET}
    GROUP BY b.n ORDER BY b.n""")

MUSCLES = text(f"""
    WITH {BUCKETS}
    SELECT e.muscle_group, sum(ws.weight_kg * ws.reps) AS volume_kg, count(*) AS working_sets
    FROM buckets b JOIN {SETS_OF_BUCKET}
    JOIN public.exercises e ON e.id = we.exercise_id
    WHERE ws.is_warmup IS NOT TRUE
    GROUP BY e.muscle_group ORDER BY volume_kg DESC, working_sets DESC, e.muscle_group""")

# The target of a day is the plan that was active then, as in food_summary.
FOOD = text(f"""
    WITH {BUCKETS}, days AS (
        SELECT eaten_on AS day, sum(calories) AS calories, sum(protein_g) AS protein_g
        FROM public.food_entries
        WHERE user_id = :me AND eaten_on BETWEEN (SELECT min(first_day) FROM buckets) AND (SELECT max(last_day) FROM buckets)
        GROUP BY eaten_on
    ), judged AS (
        SELECT days.*, plan.target FROM days LEFT JOIN LATERAL (
            SELECT p.calories AS target
            FROM public.nutrition_plan_activations a JOIN public.nutrition_plans p ON p.id = a.plan_id
            WHERE a.user_id = :me AND p.user_id = :me AND CAST(a.activated_at AT TIME ZONE :tz AS date) <= days.day
            ORDER BY a.activated_at DESC, a.id DESC LIMIT 1
        ) plan ON true
    )
    SELECT count(j.day) AS logged_food_days, round(avg(j.calories), 1) AS avg_calories,
           round(avg(j.protein_g), 1) AS avg_protein_g, round(avg(j.target), 1) AS avg_target_calories,
           count(j.target) AS days_with_target,
           count(*) FILTER (WHERE abs(j.calories - j.target) <= j.target * CAST(:tolerance AS numeric)) AS on_target_days
    FROM buckets b LEFT JOIN judged j ON j.day BETWEEN b.first_day AND b.last_day
    GROUP BY b.n ORDER BY b.n""")

WEIGHT = text(f"""
    WITH {BUCKETS}, ends AS (
        SELECT b.n, count(w.id) AS weigh_ins, round(avg(w.weight_kg), 2) AS weight_avg_kg,
               (array_agg(w.weight_kg ORDER BY w.measured_on))[1] AS weight_start_kg,
               (array_agg(w.weight_kg ORDER BY w.measured_on DESC))[1] AS weight_end_kg
        FROM buckets b LEFT JOIN public.weight_entries w
          ON w.user_id = :me AND w.measured_on BETWEEN b.first_day AND b.last_day
        GROUP BY b.n
    )
    SELECT weigh_ins, weight_avg_kg, weight_start_kg, weight_end_kg,
           CASE WHEN weigh_ins > 1 THEN weight_end_kg - weight_start_kg END AS weight_change_kg
    FROM ends ORDER BY n""")

# Consecutive days minus their row number give the same date, which identifies a run.
BEST_STREAK = text(f"""
    WITH {BUCKETS}, {LOGGED_DAYS}, runs AS (
        SELECT b.n, l.day - CAST(row_number() OVER (PARTITION BY b.n ORDER BY l.day) AS integer) AS run
        FROM buckets b JOIN logged l ON l.day BETWEEN b.first_day AND b.last_day
    ), lengths AS (SELECT n, count(*) AS days FROM runs GROUP BY n, run)
    SELECT coalesce(max(lengths.days), 0) AS best_streak_days
    FROM buckets b LEFT JOIN lengths ON lengths.n = b.n
    GROUP BY b.n ORDER BY b.n""")


def rows(session: Session, query, user: CurrentUser, tz: str, buckets: Sequence[Bucket]) -> list[dict]:
    values = {"me": user.id, "tz": tz, "tolerance": TOLERANCE,
              "starts": [b.start for b in buckets], "ends": [b.end for b in buckets]}
    return [dict(row) for row in session.execute(query, values).mappings()]


def training(session: Session, user: CurrentUser, tz: str, buckets: Sequence[Bucket]) -> list[dict]:
    return rows(session, TRAINING, user, tz, buckets)


def muscle_volumes(session: Session, user: CurrentUser, tz: str, bucket: Bucket) -> list[MuscleVolume]:
    return [MuscleVolume(**row) for row in rows(session, MUSCLES, user, tz, [bucket])]


# Periods ------------------------------------------------------------------------------

def period_of(period: Period, day: date) -> Bucket:
    """The Monday-Sunday week or the calendar month that contains the day."""
    if period == "week":
        monday = day - timedelta(days=day.weekday())
        return Bucket(monday, monday + timedelta(days=6))
    first = day.replace(day=1)
    return Bucket(first, (first + timedelta(days=31)).replace(day=1) - timedelta(days=1))


def parts_of(period: Period, bucket: Bucket) -> list[Bucket]:
    """The days of a week, or the Monday-Sunday weeks of a month, cut at its first and last day."""
    parts, day = [], bucket.start
    while day <= bucket.end:
        last = day if period == "week" else min(period_of("week", day).end, bucket.end)
        parts.append(Bucket(day, last))
        day = last + timedelta(days=1)
    return parts


def percent_change(now: float, before: float) -> float | None:
    return round((now - before) / before * 100, 1) if before else None


# Reports ------------------------------------------------------------------------------

def build_report(session: Session, user: CurrentUser, period: Period, start: date, tz: str) -> ReportMetrics:
    """Calculates the metrics from the logs. `start` is any day of the period."""
    current = period_of(period, start)
    buckets = [current, period_of(period, current.start - timedelta(days=1)), *parts_of(period, current)]
    metrics = [rows(session, query, user, tz, buckets) for query in (TRAINING, FOOD, WEIGHT, BEST_STREAK)]
    totals = []
    for bucket, lifted, food, weight, streak in zip(buckets, *metrics, strict=True):
        adherence = share_percent(food.pop("on_target_days"), food.pop("days_with_target"))
        totals.append(Totals(**bucket._asdict(), **lifted, **food, **weight, **streak, adherence_percent=adherence))
    return ReportMetrics(
        current=totals[0], previous=totals[1], parts=totals[2:],
        volume_change_percent=percent_change(totals[0].volume_kg, totals[1].volume_kg),
        muscles=muscle_volumes(session, user, tz, current))


CACHED = text("SELECT id, metrics, ai_summary FROM public.reports "
              "WHERE user_id = :me AND period = :period AND period_start = :start AND tz = :tz")
STORE = text("""
    INSERT INTO public.reports (user_id, period, period_start, period_end, tz, metrics)
    VALUES (:me, :period, :start, :end, :tz, CAST(:metrics AS jsonb))
    ON CONFLICT (user_id, period, period_start) DO UPDATE
    SET tz = excluded.tz, metrics = excluded.metrics, ai_summary = NULL, created_at = now()
    RETURNING id""")
BY_ID = text("SELECT period, period_start, tz FROM public.reports WHERE id = :id AND user_id = :me")


def stored_summary(text: str | None) -> ReportSummary | None:
    try:
        return ReportSummary.model_validate_json(text) if text else None
    except ValidationError:
        return None


def get_report(database: Database, user: CurrentUser, period: Period, day: date | None, tz: str) -> Report:
    """The report of the period that contains `day` (default: today).

    A finished period is stored and reused. Triggers (migration 09) delete the stored row
    when the user edits something it depends on. The current period is always rebuilt.
    """
    with database.user_session(user) as session:
        today = local_today(session, tz)
        day = day or today
        if not EARLIEST <= day <= period_of(period, today).end:
            raise AppError("invalid_request", "Choose a period that has already started.", 422)
        bucket = period_of(period, day)
        base = {"period": period, "start": bucket.start, "end": bucket.end, "complete": bucket.end < today}
        key = {"me": user.id, "period": period, "start": bucket.start, "tz": tz}
        if base["complete"] and (row := session.execute(CACHED, key).one_or_none()):
            try:
                return Report(**base, id=row.id, metrics=row.metrics, ai_summary=stored_summary(row.ai_summary))
            except ValidationError:
                pass  # stored by an older version of the app: build it again
        metrics = build_report(session, user, period, bucket.start, tz)
    report_id = None
    if base["complete"]:
        # Reports are server-owned: the service session writes them, scoped by the verified user id.
        with database.service_session() as session:
            report_id = session.execute(
                STORE, {**key, "end": bucket.end, "metrics": metrics.model_dump_json()}).scalar_one()
    return Report(**base, id=report_id, metrics=metrics, ai_summary=None)


def get_stored_report(database: Database, user: CurrentUser, report_id) -> Report:
    with database.user_session(user) as session:
        row = session.execute(BY_ID, {"id": report_id, "me": user.id}).one_or_none()
    if row is None:
        raise AppError("not_found", "This report does not exist.", 404)
    return get_report(database, user, row.period, row.period_start, row.tz)
