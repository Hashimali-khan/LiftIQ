"""The numbers of the Today screen. Food and water of the day come straight from Supabase."""
from datetime import timedelta

from sqlalchemy import text

from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.local_date import local_today
from app.schemas.reports import Dashboard
from app.services.report_builder import LOGGED_DAYS, muscle_volumes, period_of, training

USUAL_SESSIONS = 4

# A streak is still alive while today has nothing logged yet.
STREAK = text(f"""
    WITH {LOGGED_DAYS}, runs AS (
        SELECT day, day - CAST(row_number() OVER (ORDER BY day) AS integer) AS run FROM logged WHERE day <= :today
    )
    SELECT count(*) AS days, max(day) = :today AS logged_today
    FROM runs GROUP BY run HAVING max(day) >= CAST(:today AS date) - 1""")

# Open workouts, and the ones started today. Extra sets raise the plan, so done never exceeds planned.
TODAY = text("""
    SELECT s.id, s.name, s.started_at, s.ended_at, coalesce(sum(x.done), 0) AS done,
           coalesce(sum(greatest(x.target_sets, x.done)), 0) AS planned, coalesce(sum(x.volume_kg), 0) AS volume_kg
    FROM public.workout_sessions s LEFT JOIN (
        SELECT we.session_id, we.target_sets, count(ws.id) AS done,
               coalesce(sum(ws.weight_kg * ws.reps) FILTER (WHERE ws.is_warmup IS NOT TRUE), 0) AS volume_kg
        FROM public.workout_exercises we
        LEFT JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me
        WHERE we.user_id = :me GROUP BY we.id
    ) x ON x.session_id = s.id
    WHERE s.user_id = :me
      AND (s.ended_at IS NULL OR s.started_at >= CAST(CAST(:today AS date) AS timestamp) AT TIME ZONE :tz)
    GROUP BY s.id HAVING s.ended_at IS NULL OR sum(x.done) > 0
    ORDER BY s.ended_at IS NULL DESC, s.started_at DESC""")

EARLIER = text("""
    SELECT s.id, s.name, s.started_at, s.ended_at, sum(ws.weight_kg * ws.reps) AS volume_kg
    FROM public.workout_sessions s
    JOIN public.workout_exercises we ON we.session_id = s.id AND we.user_id = :me
    JOIN public.workout_sets ws ON ws.workout_exercise_id = we.id AND ws.user_id = :me AND ws.is_warmup IS NOT TRUE
    WHERE s.user_id = :me AND s.ended_at IS NOT NULL
      AND s.started_at < CAST(CAST(:today AS date) AS timestamp) AT TIME ZONE :tz
    GROUP BY s.id ORDER BY s.started_at DESC LIMIT :sessions""")

WEIGHTS = text("SELECT measured_on, weight_kg FROM public.weight_entries "
               "WHERE user_id = :me ORDER BY measured_on DESC LIMIT 2")


def build_dashboard(database: Database, user: CurrentUser, tz: str) -> Dashboard:
    with database.user_session(user) as session:
        today = local_today(session, tz)
        me = {"me": user.id}
        here = {**me, "today": today, "tz": tz}
        streak = session.execute(STREAK, here).one_or_none()
        current = session.execute(TODAY, here).all()
        earlier = session.execute(EARLIER, {**here, "sessions": USUAL_SESSIONS}).all()
        weights = session.execute(WEIGHTS, me).all()
        week = period_of("week", today)
        this_week, last_week = training(session, user, tz, [week, period_of("week", week.start - timedelta(days=1))])
        muscles = muscle_volumes(session, user, tz, week)

    last = next((s for s in [*current, *earlier] if s.ended_at), None)
    return Dashboard(
        today=today,
        streak_days=streak.days if streak else 0,
        logged_today=bool(streak and streak.logged_today),
        session={"id": current[0].id, "name": current[0].name, "in_progress": current[0].ended_at is None} if current else None,
        sets_done=sum(s.done for s in current),
        sets_planned=sum(s.planned for s in current),
        volume_today_kg=sum(s.volume_kg for s in current),
        usual_volume_kg=round(sum(s.volume_kg for s in earlier) / len(earlier), 2) if earlier else None,
        last_session=last and {"id": last.id, "name": last.name, "started_at": last.started_at,
                               "minutes": round((last.ended_at - last.started_at).total_seconds() / 60)},
        latest_weight={"measured_on": weights[0].measured_on, "weight_kg": weights[0].weight_kg,
                       "change_kg": weights[0].weight_kg - weights[1].weight_kg if len(weights) > 1 else None,
                       } if weights else None,
        week={"start": week.start, "sessions": this_week["sessions"], "working_sets": this_week["working_sets"],
              "volume_kg": this_week["volume_kg"], "previous_volume_kg": last_week["volume_kg"], "muscles": muscles})
