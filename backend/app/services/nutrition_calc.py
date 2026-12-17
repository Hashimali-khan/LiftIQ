"""Nutrition targets as pure functions. The AI may only move these numbers within `plan_problem`."""
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from math import ceil, floor
from typing import Literal, Protocol

Sex = Literal["male", "female"]
ActivityLevel = Literal["sedentary", "light", "moderate", "very", "extra"]
Goal = Literal["fat_loss", "muscle_gain", "maintain", "recomp"]
DayStatus = Literal["not_logged", "no_target", "under", "on_target", "over"]

ACTIVITY_FACTORS: dict[ActivityLevel, float] = {
    "sedentary": 1.2, "light": 1.375, "moderate": 1.55, "very": 1.725, "extra": 1.9,
}
CALORIE_FLOOR: dict[Sex, int] = {"female": 1200, "male": 1500}
KCAL_PER_KG = 7700
RECOMP_DEFICIT = 0.10
FIBER_PER_1000_KCAL = 14
TOLERANCE = 0.10  # plan guard rails and daily adherence

# Grams per kg of body weight overshoot for very heavy people, so both are also capped
# as a share of calories. That always leaves at least 30% for carbs.
MAX_PROTEIN_SHARE = 0.35
MIN_FAT_SHARE, MAX_FAT_SHARE = 0.20, 0.35


@dataclass(frozen=True)
class GoalRule:
    protein_per_kg: float
    fat_per_kg: float
    pace: tuple[float, float] = (0, 0)  # kg per week. Mirrors PACE_LIMITS in src/lib/profileSchema.ts.


GOAL_RULES: dict[Goal, GoalRule] = {
    "fat_loss": GoalRule(2.0, 0.8, (0.25, 1.0)),
    "muscle_gain": GoalRule(1.8, 1.0, (0.1, 0.5)),
    "maintain": GoalRule(1.8, 1.0),
    "recomp": GoalRule(2.0, 0.8),
}


@dataclass(frozen=True)
class Person:
    sex: Sex
    age: int
    height_cm: float
    weight_kg: float
    activity_level: ActivityLevel


class Targets(Protocol):
    calories: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fiber_g: int


@dataclass(frozen=True)
class Baseline:
    bmr: int
    tdee: int
    calories: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fiber_g: int
    floor_applied: bool


def age_on(born: date, today: date) -> int:
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def bmr_kcal(sex: Sex, weight_kg: float, height_cm: float, age: int) -> float:
    """Mifflin-St Jeor."""
    return 10 * weight_kg + 6.25 * height_cm - 5 * age + (5 if sex == "male" else -161)


def tdee_kcal(bmr: float, activity_level: ActivityLevel) -> float:
    return bmr * ACTIVITY_FACTORS[activity_level]


def goal_delta_kcal(goal: Goal, pace_kg_per_week: float, tdee: float) -> float:
    """Daily calories added to TDEE."""
    if goal == "recomp":
        return -RECOMP_DEFICIT * tdee
    daily = pace_kg_per_week * KCAL_PER_KG / 7
    return {"fat_loss": -daily, "muscle_gain": daily, "maintain": 0}[goal]


def fiber_target_g(calories: float) -> int:
    return round(calories * FIBER_PER_1000_KCAL / 1000)


def macro_kcal(protein_g: float, carbs_g: float, fat_g: float) -> float:
    return 4 * protein_g + 4 * carbs_g + 9 * fat_g


def macros_g(goal: Goal, weight_kg: float, calories: int) -> tuple[int, int, int]:
    """Protein, carbs and fat. Carbs take what is left."""
    rule = GOAL_RULES[goal]
    protein = min(round(rule.protein_per_kg * weight_kg), floor(calories * MAX_PROTEIN_SHARE / 4))
    fat = max(round(rule.fat_per_kg * weight_kg), ceil(calories * MIN_FAT_SHARE / 9))
    fat = min(fat, floor(calories * MAX_FAT_SHARE / 9))
    carbs = round((calories - macro_kcal(protein, 0, fat)) / 4)
    return protein, carbs, fat


def baseline_plan(person: Person, goal: Goal, pace_kg_per_week: float) -> Baseline:
    bmr = bmr_kcal(person.sex, person.weight_kg, person.height_cm, person.age)
    tdee = tdee_kcal(bmr, person.activity_level)
    wanted = round(tdee + goal_delta_kcal(goal, pace_kg_per_week, tdee))
    calories = max(wanted, CALORIE_FLOOR[person.sex])
    protein, carbs, fat = macros_g(goal, person.weight_kg, calories)
    return Baseline(bmr=round(bmr), tdee=round(tdee), calories=calories, protein_g=protein, carbs_g=carbs,
                    fat_g=fat, fiber_g=fiber_target_g(calories), floor_applied=calories > wanted)


def plan_problem(plan: Targets, baseline: Baseline, sex: Sex) -> str | None:
    """Why a suggested plan is not acceptable, or None. The text goes back to the model."""
    def far_from(value: float, expected: float, tolerance: float = TOLERANCE) -> bool:
        return abs(value - expected) > expected * tolerance

    if plan.calories < CALORIE_FLOOR[sex]:
        return f"calories must be at least {CALORIE_FLOOR[sex]}"
    if far_from(plan.calories, baseline.calories):
        return f"calories must be within 10% of {baseline.calories}"
    if far_from(macro_kcal(plan.protein_g, plan.carbs_g, plan.fat_g), plan.calories, 0.05):
        return "4 x protein_g + 4 x carbs_g + 9 x fat_g must be within 5% of calories"
    if far_from(plan.protein_g, baseline.protein_g):
        return f"protein_g must be within 10% of {baseline.protein_g}"
    # One point of slack on both shares, because grams are whole numbers.
    if not MIN_FAT_SHARE - 0.01 <= 9 * plan.fat_g / plan.calories <= MAX_FAT_SHARE + 0.01:
        return "fat_g must supply 20% to 35% of calories"
    if far_from(plan.fiber_g, baseline.fiber_g, 0.25):
        return f"fiber_g must be within 25% of {baseline.fiber_g}"
    return None


def day_status(entries: int, calories: float, target: float | None) -> DayStatus:
    if entries == 0:
        return "not_logged"
    if target is None:
        return "no_target"
    if abs(calories - target) <= target * TOLERANCE:
        return "on_target"
    return "under" if calories < target else "over"


def share_percent(part: int, whole: int) -> int | None:
    return round(100 * part / whole) if whole else None


def adherence_percent(statuses: Iterable[DayStatus]) -> int | None:
    """Share of days on target. Days without entries or without a target cannot be judged."""
    judged = [s for s in statuses if s not in ("not_logged", "no_target")]
    return share_percent(judged.count("on_target"), len(judged))
