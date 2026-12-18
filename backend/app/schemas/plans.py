from datetime import date, datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import Field, StringConstraints, model_validator

from app.services.nutrition_calc import GOAL_RULES, ActivityLevel, Goal, Sex

from .food import Contract

Grams = Annotated[int, Field(ge=0, le=2000)]
Tip = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class PlanRequest(Contract):
    goal: Goal
    pace_kg_per_week: Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)] = 0

    @model_validator(mode="after")
    def safe_pace(self) -> Self:
        low, high = GOAL_RULES[self.goal].pace
        if not low <= self.pace_kg_per_week <= high:
            raise ValueError(f"pace_kg_per_week must be between {low} and {high} for {self.goal}")
        return self


class PlanTargets(Contract):
    calories: Annotated[int, Field(ge=1, le=20000)]  # not gt: Gemini's schema has no exclusiveMinimum
    protein_g: Grams
    carbs_g: Grams
    fat_g: Grams
    fiber_g: Grams


# What the AI returns. The baseline is written in the same shape.
class PlanAnswer(PlanTargets):
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]
    tips: Annotated[list[Tip], Field(min_length=1, max_length=5)]


class PlanPreview(PlanTargets):
    bmr: int
    tdee: int
    floor_applied: bool


class PlanSnapshot(Contract):
    """The inputs a plan was calculated from."""
    sex: Sex
    age: int
    height_cm: float
    weight_kg: float
    weight_measured_on: date
    activity_level: ActivityLevel
    goal_weight_kg: float | None
    baseline: PlanPreview


class Plan(PlanTargets):
    id: UUID
    goal: Goal
    pace_kg_per_week: float
    bmr: int
    tdee: int
    explanation: str
    tips: list[str]
    source: Literal["ai", "baseline"]
    inputs_snapshot: PlanSnapshot
    is_active: bool
    created_at: datetime
