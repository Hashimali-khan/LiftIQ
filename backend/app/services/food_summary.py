from datetime import date

from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.errors import AppError
from app.schemas.food import DaySummary, DayTargets, FoodSummary
from app.services.nutrition_calc import adherence_percent, day_status

INVALID_PARAMETER = "22023"
NUTRIENTS = ("calories", "protein_g", "carbs_g", "fat_g", "fiber_g")

# The plan of a day is the last one activated on or before it, in the user's time zone.
SUMMARY = text("""
    WITH days AS (
        SELECT CAST(d AS date) AS day
        FROM generate_series(CAST(:start AS timestamp), CAST(:end AS timestamp), interval '1 day') d
    ), eaten AS (
        SELECT eaten_on, count(*) AS entries, sum(calories) AS calories, sum(protein_g) AS protein_g,
               sum(carbs_g) AS carbs_g, sum(fat_g) AS fat_g, sum(fiber_g) AS fiber_g
        FROM public.food_entries
        WHERE user_id = :me AND eaten_on BETWEEN :start AND :end
        GROUP BY eaten_on
    )
    SELECT days.day, coalesce(eaten.entries, 0) AS entries, coalesce(eaten.calories, 0) AS calories,
           coalesce(eaten.protein_g, 0) AS protein_g, coalesce(eaten.carbs_g, 0) AS carbs_g,
           coalesce(eaten.fat_g, 0) AS fat_g, coalesce(eaten.fiber_g, 0) AS fiber_g, plan.target
    FROM days
    LEFT JOIN eaten ON eaten.eaten_on = days.day
    LEFT JOIN LATERAL (
        SELECT jsonb_build_object('tdee', p.tdee, 'calories', p.calories, 'protein_g', p.protein_g,
                                  'carbs_g', p.carbs_g, 'fat_g', p.fat_g, 'fiber_g', p.fiber_g) AS target
        FROM public.nutrition_plan_activations a
        JOIN public.nutrition_plans p ON p.id = a.plan_id
        WHERE a.user_id = :me AND p.user_id = :me
          AND CAST(a.activated_at AT TIME ZONE :tz AS date) <= days.day
        ORDER BY a.activated_at DESC, a.id DESC
        LIMIT 1
    ) plan ON true
    ORDER BY days.day""")


def food_summary(database: Database, user: CurrentUser, start: date, end: date, tz: str) -> FoodSummary:
    try:
        with database.user_session(user) as session:
            rows = session.execute(SUMMARY, {"me": user.id, "start": start, "end": end, "tz": tz}).mappings().all()
    except DBAPIError as exc:
        if getattr(exc.orig, "sqlstate", None) == INVALID_PARAMETER:
            raise AppError("invalid_request", "Unknown time zone.", 422) from None
        raise
    days = []
    for row in rows:
        target = DayTargets(**row["target"]) if row["target"] else None
        days.append(DaySummary(
            date=row["day"], entries=row["entries"], target=target,
            status=day_status(row["entries"], float(row["calories"]), target.calories if target else None),
            **{name: float(row[name]) for name in NUTRIENTS}))
    statuses = [day.status for day in days]
    return FoodSummary(days=days, logged_days=sum(day.entries > 0 for day in days),
                       on_target_days=statuses.count("on_target"), adherence_percent=adherence_percent(statuses))
