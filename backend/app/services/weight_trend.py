"""Body-weight trend as pure functions. Entries are (day, kg) pairs, oldest first, one per day."""
from collections.abc import Sequence
from datetime import date, timedelta
from typing import NamedTuple

MA_DAYS = 7
RATE_DAYS = 28
MIN_RATE_DAYS = 7  # a shorter span says more about water than about weight


class Point(NamedTuple):
    date: date
    weight_kg: float
    ma7_kg: float


class Rate(NamedTuple):
    kg_per_week: float
    start: date
    end: date


def moving_average(entries: Sequence[tuple[date, float]]) -> list[Point]:
    """Mean of the weigh-ins in the 7 days up to and including each date. Missing days are skipped."""
    points, first = [], 0
    for i, (day, weight) in enumerate(entries):
        while entries[first][0] <= day - timedelta(days=MA_DAYS):
            first += 1
        window = [kg for _, kg in entries[first:i + 1]]
        points.append(Point(day, weight, round(sum(window) / len(window), 2)))
    return points


def goal_progress(start_kg: float, now_kg: float, goal_kg: float) -> float:
    """Percent of the way from the first weigh-in to the goal, from 0 to 100. Works for loss and gain."""
    if start_kg == goal_kg:
        return 100.0
    return round(min(100.0, max(0.0, (start_kg - now_kg) / (start_kg - goal_kg) * 100)), 1)


def weekly_rate(points: Sequence[Point]) -> Rate | None:
    """Change of the moving average per week, over the 4 weeks up to the last weigh-in."""
    if not points:
        return None
    last = points[-1]
    first = next(p for p in points if p.date >= last.date - timedelta(days=RATE_DAYS))
    days = (last.date - first.date).days
    if days < MIN_RATE_DAYS:
        return None
    return Rate(round((last.ma7_kg - first.ma7_kg) / days * 7, 2), first.date, last.date)
