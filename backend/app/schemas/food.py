from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Amount = Annotated[float, Field(ge=0, le=999, allow_inf_nan=False)]
Calories = Annotated[float, Field(ge=0, le=9999, allow_inf_nan=False)]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MealRequest(Contract):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class MealItem(Contract):
    name: Text
    weight_g: Annotated[float, Field(ge=0, le=10000, allow_inf_nan=False)]
    calories: Calories
    protein_g: Amount
    carbs_g: Amount
    fat_g: Amount


class MealEstimate(Contract):
    title: Text
    calories: Calories
    protein_g: Amount
    carbs_g: Amount
    fat_g: Amount
    fiber_g: Amount
    items: list[MealItem] = Field(min_length=1, max_length=30)
