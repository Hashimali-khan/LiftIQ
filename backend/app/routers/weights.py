from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.local_date import TimeZone, local_today
from app.schemas.ranges import RangeKey, range_start
from app.schemas.weights import WeightTrend
from app.services.weight_trend import goal_progress, moving_average, weekly_rate

router = APIRouter(prefix="/weights", tags=["weights"])

ENTRIES = text("SELECT measured_on, weight_kg FROM public.weight_entries WHERE user_id = :me ORDER BY measured_on")
GOAL = text("SELECT goal_weight_kg FROM public.profiles WHERE user_id = :me")


@router.get("/trend", response_model=WeightTrend)
def trend(range_key: Annotated[RangeKey, Query(alias="range")] = "1m", tz: TimeZone = "UTC",
          user: CurrentUser = Depends(get_current_user), database: Database = Depends(get_database)):
    with database.user_session(user) as session:
        start = range_start(range_key, local_today(session, tz))
        entries = [(day, float(kg)) for day, kg in session.execute(ENTRIES, {"me": user.id})]
        goal = session.execute(GOAL, {"me": user.id}).scalar_one_or_none()
    goal = None if goal is None else float(goal)
    points = moving_average(entries)  # before cutting the range, so its first average is complete
    shown = [p for p in points if start is None or p.date >= start]
    ends = [{"measured_on": day, "weight_kg": kg} for day, kg in (entries[0], entries[-1])] if entries else [None, None]
    rate = weekly_rate(points)
    return {
        "points": [p._asdict() for p in shown], "first": ends[0], "latest": ends[1],
        "change_kg": round(shown[-1].weight_kg - shown[0].weight_kg, 2) if len(shown) > 1 else None,
        "goal_weight_kg": goal,
        "goal_progress_percent": goal_progress(entries[0][1], entries[-1][1], goal) if entries and goal else None,
        "rate": rate and rate._asdict(),
    }
