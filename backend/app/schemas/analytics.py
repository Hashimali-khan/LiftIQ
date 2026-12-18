from datetime import date
from uuid import UUID

from .food import Contract
from .reports import MuscleVolume


class TrainedExercise(Contract):
    id: UUID
    name: str
    sessions: int


class ExerciseSession(Contract):
    session_id: UUID
    date: date
    best_e1rm_kg: float | None  # None without a weighted set of 12 reps or fewer
    top_weight_kg: float
    top_reps: int


class ExerciseTrend(Contract):
    id: UUID
    name: str
    sessions: list[ExerciseSession]


class MuscleVolumes(Contract):
    start: date | None
    end: date
    total_kg: float
    muscles: list[MuscleVolume]


class WeekVolume(Contract):
    start: date
    end: date
    sessions: int
    working_sets: int
    volume_kg: float
