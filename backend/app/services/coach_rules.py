"""The coach's decisions as pure functions. The AI only explains what is decided here."""
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal, NamedTuple

from app import coach_config as cfg
from app.services.weight_trend import Point
from app.services.workout_stats import best_e1rm_kg, top_set


class WorkSet(NamedTuple):
    weight_kg: float
    reps: int
    rir: int | None = None
    is_warmup: bool = False


class Session(NamedTuple):
    """The working sets of one exercise in one finished workout."""
    day: date
    sets: Sequence[WorkSet]


SuggestionKind = Literal["add_weight", "add_reps", "repeat"]
# Why, in a form that can be tested and turned into a sentence.
SuggestionRule = Literal["range_done", "more_reps", "step_too_big", "hold_reps", "long_break"]


@dataclass(frozen=True)
class Overload:
    kind: SuggestionKind
    rule: SuggestionRule
    weight_kg: float
    reps: int


def suggest_overload(last: Session, plate_step_kg: float, today: date) -> Overload:
    """Double progression from the last workout. The result is the target for the top set.

    Every set at the top of the rep range with 2 or more reps in reserve: add one plate step
    and start again at the bottom of the range. Otherwise the same weight with one more rep.
    """
    top = top_set(last.sets)
    if top is None:
        raise ValueError("a session needs a working set")
    weight, reps = float(top.weight_kg), top.reps
    if (today - last.day).days > cfg.LONG_BREAK_DAYS:
        return Overload("repeat", "long_break", weight, reps)
    work = [s for s in last.sets if not s.is_warmup]
    easy = all(s.reps >= cfg.REP_MAX and s.rir is not None and s.rir >= cfg.MIN_RIR_TO_ADD_WEIGHT for s in work)
    if easy:
        if plate_step_kg <= weight * cfg.MAX_INCREASE + 1e-9:
            return Overload("add_weight", "range_done", round(weight + plate_step_kg, 2), cfg.REP_MIN)
        # One plate is too much for a light lift, and bodyweight has no plates at all.
        return Overload("add_reps", "step_too_big", weight, reps + 1)
    if reps >= cfg.REP_MAX:
        return Overload("repeat", "hold_reps", weight, reps)
    return Overload("add_reps", "more_reps", weight, reps + 1)


@dataclass(frozen=True)
class StrengthPlateau:
    start: date
    end: date
    sessions: int
    start_e1rm_kg: float
    best_e1rm_kg: float  # the best one after the first workout


def strength_plateau(history: Sequence[Session], today: date) -> StrengthPlateau | None:
    """`history` is oldest first. Looks at the latest workouts that are at least 4 AND span at least 3 weeks,
    so someone who trains a lift twice a week is not judged on 10 days."""
    tested = [(s.day, e1rm) for s in history
              if (today - s.day).days <= cfg.PLATEAU_LOOKBACK_DAYS and (e1rm := best_e1rm_kg(s.sets))]
    if not tested or (today - tested[-1][0]).days > cfg.RECENT_DAYS:
        return None
    last_day = tested[-1][0]
    first = next((i for i in range(len(tested) - cfg.PLATEAU_MIN_SESSIONS, -1, -1)
                  if (last_day - tested[i][0]).days >= cfg.PLATEAU_MIN_DAYS), None)
    if first is None:
        return None
    (start_day, start), *rest = tested[first:]
    best = max(e1rm for _, e1rm in rest)
    if best >= start * (1 + cfg.PLATEAU_MIN_GAIN):
        return None
    return StrengthPlateau(start_day, last_day, len(rest) + 1, start, best)


@dataclass(frozen=True)
class WeightPlateau:
    start: date
    end: date
    start_ma_kg: float
    end_ma_kg: float

    @property
    def change_kg(self) -> float:
        return round(self.end_ma_kg - self.start_ma_kg, 2)


def weight_plateau(points: Sequence[Point], goal: str | None, goal_weight_kg: float | None,
                   today: date) -> WeightPlateau | None:
    """`points` is the 7-day moving average, oldest first."""
    if goal not in ("fat_loss", "muscle_gain") or not points:
        return None
    last = points[-1]
    slack = timedelta(days=cfg.WEIGHT_PLATEAU_SLACK_DAYS)
    if last.date < today - slack:
        return None  # too old to say anything about now
    if goal_weight_kg is not None and (
            last.ma7_kg <= goal_weight_kg if goal == "fat_loss" else last.ma7_kg >= goal_weight_kg):
        return None  # staying here is the goal
    target = last.date - timedelta(days=cfg.WEIGHT_PLATEAU_DAYS)
    first = next((p for p in reversed(points) if p.date <= target), None)
    if first is None or first.date < target - slack:
        return None
    if sum(p.date >= first.date for p in points) < cfg.WEIGHT_PLATEAU_MIN_WEIGH_INS:
        return None
    plateau = WeightPlateau(first.date, last.date, first.ma7_kg, last.ma7_kg)
    return plateau if abs(plateau.change_kg) < cfg.WEIGHT_PLATEAU_KG else None
