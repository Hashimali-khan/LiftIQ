from datetime import date
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.services.nutrition_calc import DayStatus

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Amount = Annotated[float, Field(ge=0, le=999, allow_inf_nan=False)]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MealRequest(Contract):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class MealItem(Contract):
    name: Text
    weight_g: Annotated[float, Field(ge=0, le=10000, allow_inf_nan=False)]
    calories: Annotated[float, Field(ge=0, le=3000, allow_inf_nan=False)]  # more is not one item of one meal
    protein_g: Amount
    carbs_g: Amount
    fat_g: Amount
    fiber_g: Amount


# No totals: the user edits the items, so the app always adds them up itself.
class MealEstimate(Contract):
    items: list[MealItem] = Field(max_length=30)


class DayTargets(Contract):
    tdee: int
    calories: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fiber_g: int


class DaySummary(Contract):
    date: date
    entries: int
    calories: float
    protein_g: float
    carbs_g: float
    fat_g: float
    fiber_g: float
    target: DayTargets | None
    status: DayStatus


class FoodSummary(Contract):
    days: list[DaySummary]
    logged_days: int
    on_target_days: int
    adherence_percent: int | None
