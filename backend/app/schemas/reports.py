from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from .food import Contract
from .vocab import MuscleGroup

Period = Literal["week", "month"]


class Totals(Contract):
    """Everything measured between two days, both included. None means there is nothing to measure."""
    start: date
    end: date
    sessions: int
    working_sets: int
    volume_kg: float
    prs: int
    logged_food_days: int
    avg_calories: float | None  # per day with food
    avg_protein_g: float | None
    avg_target_calories: float | None
    adherence_percent: int | None
    weigh_ins: int
    weight_start_kg: float | None
    weight_end_kg: float | None
    weight_change_kg: float | None
    weight_avg_kg: float | None
    best_streak_days: int


class MuscleVolume(Contract):
    muscle_group: MuscleGroup
    volume_kg: float
    working_sets: int


class ReportMetrics(Contract):
    current: Totals
    previous: Totals
    volume_change_percent: float | None  # None if the previous period has no volume
    parts: list[Totals]  # the days of a week, or the weeks of a month
    muscles: list[MuscleVolume]


Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=220)]


class ReportSummary(Contract):
    """Written by the AI around the metrics. Stored as JSON text in reports.ai_summary."""
    summary: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]
    wins: list[Line] = Field(max_length=4)
    focus_areas: list[Line] = Field(max_length=3)


class Report(Contract):
    id: UUID | None  # None while the period is running: it is not stored
    period: Period
    start: date
    end: date
    complete: bool
    metrics: ReportMetrics
    ai_summary: ReportSummary | None


class TodaySession(Contract):
    id: UUID
    name: str
    in_progress: bool


class LastSession(Contract):
    id: UUID
    name: str
    started_at: datetime
    minutes: int


class WeekSoFar(Contract):
    start: date
    sessions: int
    working_sets: int
    volume_kg: float
    previous_volume_kg: float
    muscles: list[MuscleVolume]


class DashboardWeight(Contract):
    measured_on: date
    weight_kg: float
    change_kg: float | None  # since the weigh-in before


class Dashboard(Contract):
    today: date
    streak_days: int
    logged_today: bool
    session: TodaySession | None  # in progress, or done today
    sets_done: int
    sets_planned: int
    volume_today_kg: float
    usual_volume_kg: float | None  # average of the last 4 workouts before today
    last_session: LastSession | None
    latest_weight: DashboardWeight | None
    week: WeekSoFar
