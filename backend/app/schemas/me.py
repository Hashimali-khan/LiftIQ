from datetime import date, datetime
from typing import Literal
from uuid import UUID

from .food import Contract


class Profile(Contract):
    name: str
    sex: Literal["male", "female"] | None
    date_of_birth: date | None
    height_cm: float | None
    activity_level: str | None
    unit_pref: Literal["kg", "lb"]
    goal_weight_kg: float | None
    goal: str | None
    pace_kg_per_week: float | None
    rest_seconds_default: int
    plate_step_kg: float
    onboarded_at: datetime | None


class LatestWeight(Contract):
    measured_on: date
    weight_kg: float


class ActivePlan(Contract):
    id: UUID
    goal: str
    pace_kg_per_week: float
    calories: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fiber_g: int
    source: Literal["ai", "baseline"]
    created_at: datetime


class MeResponse(Contract):
    id: UUID
    email: str | None
    profile: Profile | None
    latest_weight: LatestWeight | None
    active_plan: ActivePlan | None
