from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.coach_config import CHAT_HISTORY_MESSAGES, MAX_EXERCISES
from app.services.coach_rules import SuggestionKind

from .food import Contract
from .vocab import Equipment, MuscleGroup


def text_up_to(length: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=length)]


Message = text_up_to(2000)
NoteSource = Literal["ai", "rule"]


# Numbers from the user's own sets --------------------------------------------------------

class E1rmPoint(Contract):
    date: date
    e1rm_kg: float


class Lift(Contract):
    """The last finished workout with an exercise."""
    exercise_id: UUID
    exercise_name: str
    date: date
    top_weight_kg: float
    top_reps: int
    working_sets: int
    best_e1rm_kg: float | None  # None for bodyweight sets and for more than 12 reps
    history: list[E1rmPoint]  # oldest first


class Suggestion(Contract):
    lift: Lift
    kind: SuggestionKind
    weight_kg: float
    reps: int
    reason: str
    reason_source: NoteSource


class StrengthAlert(Contract):
    kind: Literal["strength"] = "strength"
    lift: Lift
    start: date
    end: date
    sessions: int
    start_e1rm_kg: float
    best_e1rm_kg: float
    advice: str
    advice_source: NoteSource


class WeightAlert(Contract):
    kind: Literal["weight"] = "weight"
    goal: Literal["fat_loss", "muscle_gain"]
    start: date
    end: date
    start_ma_kg: float
    end_ma_kg: float
    change_kg: float
    advice: str
    advice_source: NoteSource


PlateauAlert = Annotated[StrengthAlert | WeightAlert, Field(discriminator="kind")]


# What the AI writes about several suggestions or plateaus at once
class Note(Contract):
    id: text_up_to(10)
    text: text_up_to(500)


class Notes(Contract):
    notes: list[Note] = Field(max_length=MAX_EXERCISES)


# Chat ------------------------------------------------------------------------------------

class HistoryMessage(Contract):
    role: Literal["user", "assistant"]
    content: Message


class CoachRequest(Contract):
    message: Message
    history: list[HistoryMessage] = Field(default_factory=list, max_length=CHAT_HISTORY_MESSAGES)


class CoachAnswer(Contract):
    reply: text_up_to(4000)
    recommendations: list[Message] = Field(max_length=5)
    exercises: list[text_up_to(200)] = Field(max_length=5)


class CoachReply(Contract):
    reply: str
    recommendations: list[str]
    lifts: list[Lift]  # the user's real numbers for the exercises the answer is about


# Weekly plan -----------------------------------------------------------------------------

class WeeklyPlanRequest(Contract):
    days_per_week: Annotated[int, Field(ge=1, le=6)]
    equipment: list[Equipment] = Field(min_length=1, max_length=len(Equipment))


class PlannedExerciseAnswer(Contract):
    name: text_up_to(200)
    sets: Annotated[int, Field(ge=1, le=8)]
    reps_min: Annotated[int, Field(ge=1, le=50)]
    reps_max: Annotated[int, Field(ge=1, le=50)]


class PlannedDayAnswer(Contract):
    name: text_up_to(60)
    focus: text_up_to(300)
    exercises: list[PlannedExerciseAnswer] = Field(min_length=1, max_length=12)


class WeeklyPlanAnswer(Contract):
    summary: text_up_to(800)
    days: list[PlannedDayAnswer] = Field(min_length=1, max_length=7)


class PlannedExercise(Contract):
    exercise_id: UUID
    name: str
    muscle_group: MuscleGroup
    sets: int
    reps_min: int
    reps_max: int


class PlannedDay(Contract):
    name: str
    focus: str
    exercises: list[PlannedExercise]


class WeeklyPlan(Contract):
    summary: str
    days: list[PlannedDay]
