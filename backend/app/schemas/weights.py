from datetime import date

from .food import Contract
from .me import LatestWeight


class TrendPoint(Contract):
    date: date
    weight_kg: float
    ma7_kg: float


class TrendRate(Contract):
    kg_per_week: float
    start: date
    end: date


class WeightTrend(Contract):
    points: list[TrendPoint]
    first: LatestWeight | None  # the first weigh-in ever: the start of the goal progress
    latest: LatestWeight | None
    change_kg: float | None  # within the range; needs two weigh-ins
    goal_weight_kg: float | None
    goal_progress_percent: float | None
    rate: TrendRate | None
