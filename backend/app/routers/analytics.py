from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.errors import AppError
from app.core.local_date import TimeZone, local_today
from app.schemas.analytics import ExerciseTrend, MuscleVolumes, TrainedExercise, WeekVolume
from app.schemas.ranges import RangeKey, range_start
from app.services.report_builder import EARLIEST, Bucket, muscle_volumes, period_of, training
from app.services.workout_stats import MAX_E1RM_REPS

router = APIRouter(prefix="/analytics", tags=["analytics"])
User = Annotated[CurrentUser, Depends(get_current_user)]
Db = Annotated[Database, Depends(get_database)]
Range = Annotated[RangeKey, Query(alias="range")]

TRAINED = text("""
    SELECT e.id, e.name, count(DISTINCT we.session_id) AS sessions
    FROM public.workout_exercises we
    JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE
    JOIN public.exercises e ON e.id = we.exercise_id
    WHERE we.user_id = :me
    GROUP BY e.id ORDER BY sessions DESC, e.name""")
EXERCISE = text("SELECT id, name FROM public.exercises WHERE id = :id AND (user_id IS NULL OR user_id = :me)")
# Same formula and rep limit as workout_stats.e1rm_kg. Sets without added weight have no 1RM.
BEST_SETS = text("""
    SELECT s.id AS session_id, CAST(s.started_at AT TIME ZONE :tz AS date) AS date,
           max(round(ws.weight_kg * (1 + ws.reps / 30.0), 2)) FILTER (WHERE ws.reps <= :max_reps AND ws.weight_kg > 0) AS best_e1rm_kg,
           (array_agg(ws.weight_kg ORDER BY ws.weight_kg DESC, ws.reps DESC))[1] AS top_weight_kg,
           (array_agg(ws.reps ORDER BY ws.weight_kg DESC, ws.reps DESC))[1] AS top_reps
    FROM public.workout_sessions s
    JOIN public.workout_exercises we ON we.session_id = s.id AND we.user_id = :me
    JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE
    WHERE s.user_id = :me AND we.exercise_id = :id
      AND s.started_at >= CAST(CAST(:start AS date) AS timestamp) AT TIME ZONE :tz
    GROUP BY s.id ORDER BY s.started_at""")


@router.get("/exercises", response_model=list[TrainedExercise])
def trained_exercises(user: User, database: Db):
    """Exercises with at least one working set, most trained first."""
    with database.user_session(user) as session:
        return session.execute(TRAINED, {"me": user.id}).mappings().all()


@router.get("/exercise/{exercise_id}", response_model=ExerciseTrend)
def exercise_trend(exercise_id: UUID, user: User, database: Db, range_key: Range = "3m", tz: TimeZone = "UTC"):
    """Best estimated 1RM and top set of every workout with the exercise."""
    with database.user_session(user) as session:
        start = range_start(range_key, local_today(session, tz)) or EARLIEST
        exercise = session.execute(EXERCISE, {"id": exercise_id, "me": user.id}).one_or_none()
        if exercise is None:
            raise AppError("not_found", "This exercise does not exist.", 404)
        sessions = session.execute(BEST_SETS, {"me": user.id, "id": exercise_id, "tz": tz, "start": start,
                                               "max_reps": MAX_E1RM_REPS}).mappings().all()
    return {"id": exercise.id, "name": exercise.name, "sessions": sessions}


@router.get("/muscle-volume", response_model=MuscleVolumes)
def muscle_volume(user: User, database: Db, range_key: Range = "1m", tz: TimeZone = "UTC"):
    with database.user_session(user) as session:
        today = local_today(session, tz)
        start = range_start(range_key, today)
        muscles = muscle_volumes(session, user, tz, Bucket(start or EARLIEST, today))
    return {"start": start, "end": today, "muscles": muscles, "total_kg": round(sum(m.volume_kg for m in muscles), 2)}


@router.get("/weekly-volume", response_model=list[WeekVolume])
def weekly_volume(user: User, database: Db, weeks: Annotated[int, Query(ge=1, le=104)] = 12, tz: TimeZone = "UTC"):
    """The last `weeks` Monday-Sunday weeks, oldest first. The last one is still running."""
    with database.user_session(user) as session:
        this_week = period_of("week", local_today(session, tz))
        buckets = [Bucket(this_week.start - timedelta(weeks=i), this_week.end - timedelta(weeks=i))
                   for i in reversed(range(weeks))]
        totals = training(session, user, tz, buckets)
    return [{**bucket._asdict(), **{key: row[key] for key in ("sessions", "working_sets", "volume_kg")}}
            for bucket, row in zip(buckets, totals, strict=True)]
