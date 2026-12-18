"""Workout numbers as pure functions. src/lib/workoutStats.ts and log_workout_set use the same formulas."""
from collections.abc import Iterable
from typing import Protocol

# Above 12 reps the Epley estimate is too unreliable to show.
MAX_E1RM_REPS = 12


class SetLike(Protocol):
    weight_kg: float
    reps: int
    is_warmup: bool


def working_sets(sets: Iterable[SetLike]) -> list[SetLike]:
    return [s for s in sets if not s.is_warmup]


def volume_kg(sets: Iterable[SetLike]) -> float:
    """Sum of weight x reps over working sets."""
    return round(sum(float(s.weight_kg) * s.reps for s in working_sets(sets)), 2)


def e1rm_kg(weight_kg: float, reps: int) -> float | None:
    """Epley estimated one-rep max, or None outside 1-12 reps."""
    if not 1 <= reps <= MAX_E1RM_REPS:
        return None
    return round(float(weight_kg) * (1 + reps / 30), 2)


def best_e1rm_kg(sets: Iterable[SetLike]) -> float | None:
    values = [e1rm_kg(s.weight_kg, s.reps) for s in working_sets(sets)]
    return max((v for v in values if v is not None), default=None)


def top_set(sets: Iterable[SetLike]) -> SetLike | None:
    """The heaviest working set; more reps wins a tie."""
    return max(working_sets(sets), key=lambda s: (s.weight_kg, s.reps), default=None)
