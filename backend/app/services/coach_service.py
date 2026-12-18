"""The coach: rules decide, the AI explains. Everything except the chat and the weekly plan works without AI."""
import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Literal
from uuid import UUID

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text

from app import coach_config as cfg
from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.errors import AppError
from app.core.local_date import local_today
from app.prompts import load_prompt
from app.schemas.coach import (
    CoachAnswer, CoachReply, CoachRequest, Lift, NoteSource, Notes, PlateauAlert, PlannedDay, StrengthAlert, Suggestion,
    WeeklyPlan, WeeklyPlanAnswer, WeeklyPlanRequest, WeightAlert,
)
from app.schemas.vocab import MuscleGroup
from app.services.ai_service import AIService
from app.services.coach_data import (
    Person, Trained, load_food, load_person, load_plan, load_trained, load_weight_points, recent_workouts, set_text,
)
from app.services.coach_rules import (
    Overload, StrengthPlateau, WeightPlateau, strength_plateau, suggest_overload, weight_plateau,
)
from app.services.fact_check import number_problem, numbers_of
from app.services.nutrition_calc import share_percent
from app.services.units import Units, number
from app.services.weight_trend import weekly_rate

# Notes: one sentence or two about a decision ------------------------------------------------

NoteKind = Literal["overload", "plateau"]

READ_NOTES = text("""
    SELECT subject, facts_hash, note, source,
           source = 'rule' AND created_at < now() - make_interval(mins => :minutes) AS try_again
    FROM public.coach_notes
    WHERE user_id = :me AND kind = :kind AND day = :day AND subject = ANY(CAST(:subjects AS text[]))""")
SAVE_NOTE = text("""
    INSERT INTO public.coach_notes (user_id, kind, subject, day, facts_hash, note, source)
    VALUES (:me, :kind, :subject, :day, :facts_hash, :note, :source)
    ON CONFLICT (user_id, kind, subject) DO UPDATE
    SET day = excluded.day, facts_hash = excluded.facts_hash, note = excluded.note, source = excluded.source,
        created_at = now()""")


@dataclass(frozen=True)
class Topic:
    """A decision that needs a sentence. `template` is used when there is no valid AI note."""
    subject: str
    facts: dict
    template: str

    @property
    def facts_hash(self) -> str:
        return hashlib.sha256(json.dumps(self.facts, sort_keys=True).encode()).hexdigest()


def read_notes(database: Database, user: CurrentUser, kind: NoteKind, topics: Sequence[Topic], day: date) -> dict:
    # coach_notes is backend-only, like ai_logs: every statement is scoped by the verified user id.
    with database.service_session() as session:
        stored = session.execute(READ_NOTES, {
            "me": user.id, "kind": kind, "day": day, "subjects": [t.subject for t in topics],
            "minutes": cfg.RETRY_TEMPLATE_NOTE_MINUTES}).all()
    hashes = {t.subject: t.facts_hash for t in topics}
    return {row.subject: row for row in stored if row.facts_hash == hashes[row.subject]}


def save_notes(database: Database, user: CurrentUser, kind: NoteKind, topics: Sequence[Topic], day: date,
               notes: dict[str, tuple[str, NoteSource]]) -> None:
    with database.service_session() as session:
        session.execute(SAVE_NOTE, [
            {"me": user.id, "kind": kind, "subject": t.subject, "day": day, "facts_hash": t.facts_hash,
             "note": notes[t.subject][0], "source": notes[t.subject][1]} for t in topics])


async def ask_for_notes(ai: AIService, user: CurrentUser, prompt: str, topics: Sequence[Topic]) -> dict[str, str]:
    """One AI call for all topics. Notes with a number that is not in their own facts are left out."""
    by_id = {str(n): topic for n, topic in enumerate(topics, start=1)}

    def good(answer: Notes) -> dict[str, str]:
        return {by_id[note.id].subject: note.text for note in answer.notes
                if note.id in by_id and not number_problem([note.text], numbers_of(by_id[note.id].facts))}

    answer = await ai.try_json(
        user=user, feature=prompt, schema=Notes, system=load_prompt(prompt),
        payload={"items": [{"id": n, **topic.facts} for n, topic in by_id.items()]},
        check=lambda a: None if good(a) else "No note was usable. Use the ids and only numbers from the same item.",
        deadline_seconds=cfg.NOTES_DEADLINE_SECONDS)
    return good(answer) if answer else {}


async def notes_for(database: Database, ai: AIService, user: CurrentUser, kind: NoteKind, prompt: str,
                    topics: Sequence[Topic], day: date, explain: bool) -> dict[str, tuple[str, NoteSource]]:
    """Text and source per subject. Asks the AI at most once per subject and day while the facts stay the same;
    after a failure it may try again an hour later. With `explain` off, the AI is never asked."""
    if not topics:
        return {}
    stored = await run_in_threadpool(read_notes, database, user, kind, topics, day)
    notes = {t.subject: (t.template, "rule") for t in topics}
    notes |= {subject: (row.note, row.source) for subject, row in stored.items()}
    missing = [t for t in topics if t.subject not in stored or stored[t.subject].try_again]
    if explain and missing:
        written = await ask_for_notes(ai, user, prompt, missing)
        notes |= {t.subject: (written[t.subject], "ai") if t.subject in written else (t.template, "rule") for t in missing}
        await run_in_threadpool(save_notes, database, user, kind, missing, day, notes)
    return notes


# Overload suggestions -----------------------------------------------------------------------

def overload_reason(overload: Overload, units: Units, plate_step_kg: float) -> str:
    target = set_text(units, overload.weight_kg, overload.reps)
    return {
        "range_done": f"Every set reached {cfg.REP_MAX} reps with at least {cfg.MIN_RIR_TO_ADD_WEIGHT} in reserve, "
                      f"so add {units.load(plate_step_kg)} and start again at {cfg.REP_MIN} reps.",
        "more_reps": f"Keep the weight and add one rep per set, until every set reaches {cfg.REP_MAX} "
                     f"with {cfg.MIN_RIR_TO_ADD_WEIGHT} in reserve.",
        "step_too_big": f"You are ready for more, but another {units.load(plate_step_kg)} would be a big jump here, "
                        "so add one rep per set first.",
        "hold_reps": f"Repeat this until every set reaches {cfg.REP_MAX} reps with {cfg.MIN_RIR_TO_ADD_WEIGHT} in reserve. "
                     "Then add weight.",
        "long_break": f"It has been more than {cfg.LONG_BREAK_DAYS} days, so match {target} again before you progress. "
                      "Go lighter if it feels heavy.",
    }[overload.rule]


def overload_topic(trained: Trained, overload: Overload, person: Person) -> Topic:
    units = Units(person.unit)
    why = overload_reason(overload, units, person.plate_step_kg)
    return Topic(str(trained.id), {
        "exercise": trained.name,
        "next_target": set_text(units, overload.weight_kg, overload.reps),
        "last_workout": trained.last.day.isoformat(),
        "last_sets": [set_text(units, s.weight_kg, s.reps) + ("" if s.rir is None else f", RIR {s.rir}")
                      for s in trained.last.sets],
        "rep_range": f"{cfg.REP_MIN} to {cfg.REP_MAX}",
        "why": why,
    }, why)


def load_suggestions(database: Database, user: CurrentUser, tz: str, ids: Sequence[UUID]):
    with database.user_session(user) as session:
        today = local_today(session, tz)
        person = load_person(session, user)
        trained = load_trained(session, user, tz, ids)
    return today, person, [(t, suggest_overload(t.last, person.plate_step_kg, today)) for t in trained]


async def suggestions(database: Database, ai: AIService, user: CurrentUser, tz: str, ids: Sequence[UUID],
                      explain: bool) -> list[Suggestion]:
    today, person, decided = await run_in_threadpool(load_suggestions, database, user, tz, ids)
    topics = [overload_topic(trained, overload, person) for trained, overload in decided]
    notes = await notes_for(database, ai, user, "overload", "overload_reason", topics, today, explain)
    result = [Suggestion(lift=trained.lift(), kind=overload.kind, weight_kg=overload.weight_kg, reps=overload.reps,
                         reason=notes[str(trained.id)][0], reason_source=notes[str(trained.id)][1])
              for trained, overload in decided]
    # The most interesting one first. The sort is stable: after that, the last trained one.
    return sorted(result, key=lambda s: s.kind != "add_weight")


# Plateaus -----------------------------------------------------------------------------------

def strength_topic(trained: Trained, plateau: StrengthPlateau, person: Person) -> Topic:
    units = Units(person.unit)
    lift = trained.lift()
    lighter = max(person.plate_step_kg,
                  round(lift.top_weight_kg * (1 - cfg.DELOAD) / person.plate_step_kg) * person.plate_step_kg)
    plan = (f"If the next workout does not move it either, take one lighter week at about {units.load(lighter)}, "
            "then build back up.")
    return Topic(str(trained.id), {
        "type": "strength", "exercise": trained.name, "workouts": plateau.sessions,
        "from": plateau.start.isoformat(), "to": plateau.end.isoformat(),
        "estimated_1rm_at_the_start": units.text(plateau.start_e1rm_kg),
        "best_estimated_1rm_since": units.text(plateau.best_e1rm_kg),
        "last_top_set": set_text(units, lift.top_weight_kg, lift.top_reps),
        "plan": plan,
    }, f"{plan} Sleep, food and steady technique matter here too.")


def weight_topic(plateau: WeightPlateau, person: Person, food: dict, plan: dict | None) -> Topic:
    units = Units(person.unit)
    logged, days = food["logged_food_days"], cfg.WEIGHT_PLATEAU_DAYS
    if logged < days * 0.8:
        advice = (f"You logged food on {logged} of the last {days} days. Log every day for a week, with cooking oil "
                  "and drinks, before you change your targets.")
    else:
        advice = "Check portions, cooking oil and drinks first. Then create a new plan, so it uses your current weight."
    return Topic("weight", {
        "type": "body weight", "goal": person.goal.replace("_", " "), "days": (plateau.end - plateau.start).days,
        "seven_day_average_at_the_start": units.text(plateau.start_ma_kg, 2),
        "seven_day_average_now": units.text(plateau.end_ma_kg, 2),
        "change": units.text(plateau.change_kg, 2, sign=True),
        "food_logged_on": f"{logged} of the last {days} days",
        "average_calories_eaten": number(food["avg_calories"], " kcal"),
        "calorie_target": number(plan["calories"], " kcal") if plan else None,
        "plan": advice,
    }, advice)


@dataclass(frozen=True)
class Stalled:
    strength: list[tuple[Trained, StrengthPlateau]]
    weight: WeightPlateau | None


def find_stalled(trained: Sequence[Trained], points, person: Person, today: date) -> Stalled:
    strength = [(t, plateau) for t in trained if (plateau := strength_plateau(t.sessions, today))]
    return Stalled(strength, weight_plateau(points, person.goal, person.goal_weight_kg, today))


def load_plateaus(database: Database, user: CurrentUser, tz: str):
    with database.user_session(user) as session:
        today = local_today(session, tz)
        person = load_person(session, user)
        stalled = find_stalled(load_trained(session, user, tz), load_weight_points(session, user, today), person, today)
        topics = [strength_topic(t, plateau, person) for t, plateau in stalled.strength]
        if stalled.weight:
            topics.append(weight_topic(stalled.weight, person, load_food(session, user, tz, today, cfg.WEIGHT_PLATEAU_DAYS),
                                       load_plan(session, user)))
    return today, person, stalled, topics


async def plateaus(database: Database, ai: AIService, user: CurrentUser, tz: str, explain: bool) -> list[PlateauAlert]:
    today, person, stalled, topics = await run_in_threadpool(load_plateaus, database, user, tz)
    notes = await notes_for(database, ai, user, "plateau", "plateau_advice", topics, today, explain)

    def note(subject: str) -> dict:
        return dict(zip(("advice", "advice_source"), notes[subject]))

    alerts: list[PlateauAlert] = [
        StrengthAlert(lift=t.lift(), start=p.start, end=p.end, sessions=p.sessions, start_e1rm_kg=p.start_e1rm_kg,
                      best_e1rm_kg=p.best_e1rm_kg, **note(str(t.id))) for t, p in stalled.strength]
    if p := stalled.weight:
        alerts.append(WeightAlert(goal=person.goal, start=p.start, end=p.end, start_ma_kg=p.start_ma_kg,
                                  end_ma_kg=p.end_ma_kg, change_kg=p.change_kg, **note("weight")))
    return alerts


# Chat ---------------------------------------------------------------------------------------

def load_chat_data(database: Database, user: CurrentUser, tz: str) -> tuple[dict, dict[str, Lift]]:
    """A compact summary for the model, and the lifts it may refer to by name. No name, email or id is sent."""
    with database.user_session(user) as session:
        today = local_today(session, tz)
        person = load_person(session, user)
        units = Units(person.unit)
        trained = load_trained(session, user, tz)
        points = load_weight_points(session, user, today)
        food = load_food(session, user, tz, today, 7)
        plan = load_plan(session, user)
        workouts = recent_workouts(session, user, tz, units)
    stalled = find_stalled(trained, points, person, today)
    trained = trained[:cfg.CHAT_LIFTS]
    lifts = {t.name: t.lift() for t in trained}
    rate = weekly_rate(points)
    data = {
        "today": today.isoformat(),
        "goal": person.goal,
        "goal_weight": units.text(person.goal_weight_kg) if person.goal_weight_kg else None,
        "chosen_pace": f"{units.text(person.pace_kg_per_week, 2)} per week" if person.pace_kg_per_week else None,
        "daily_targets": plan and {
            "calories": number(plan["calories"], " kcal"),
            **{name: f"{plan[f'{name}_g']} g" for name in ("protein", "carbs", "fat", "fiber")},
            "estimated_daily_use": number(plan["tdee"], " kcal")},
        "food_last_7_full_days": {
            "days_logged": food["logged_food_days"],
            "average_calories": number(food["avg_calories"], " kcal"),
            "average_protein": number(food["avg_protein_g"], " g"),
            "adherence_percent": share_percent(food["on_target_days"], food["days_with_target"]),
        } if food["logged_food_days"] else "nothing logged",
        "weight": {
            "latest": units.text(points[-1].weight_kg), "measured_on": points[-1].date.isoformat(),
            "seven_day_average": units.text(points[-1].ma7_kg),
            "trend": f"{units.text(rate.kg_per_week, 2, sign=True)} per week since {rate.start}" if rate else None,
        } if points else "no weigh-ins",
        "last_workouts": workouts or "none finished",
        "lifts": [{
            "exercise": t.name, "last_top_set": set_text(units, lifts[t.name].top_weight_kg, lifts[t.name].top_reps),
            "date": t.last.day.isoformat(),
            "estimated_1rm": units.text(lifts[t.name].best_e1rm_kg) if lifts[t.name].best_e1rm_kg else None,
            "next_target": set_text(units, overload.weight_kg, overload.reps),
        } for t in trained for overload in [suggest_overload(t.last, person.plate_step_kg, today)]],
        "stalled": [f"{t.name}: estimated 1RM has not risen by 1% since {p.start}" for t, p in stalled.strength]
                   + ([f"body weight: {units.text(stalled.weight.change_kg, 2, sign=True)} since {stalled.weight.start}"]
                      if stalled.weight else []),
    }
    return data, lifts


async def chat(database: Database, ai: AIService, user: CurrentUser, tz: str, body: CoachRequest) -> CoachReply:
    data, lifts = await run_in_threadpool(load_chat_data, database, user, tz)
    answer = await ai.ask_json(
        user=user, feature="coach_chat", schema=CoachAnswer, system=load_prompt("coach_chat"),
        payload={"user_data": data, **body.model_dump()})
    by_name = {name.casefold(): lift for name, lift in lifts.items()}
    named = dict.fromkeys(name.casefold() for name in answer.exercises)
    return CoachReply(reply=answer.reply, recommendations=answer.recommendations,
                      lifts=[by_name[name] for name in named if name in by_name][:3])


# Weekly plan --------------------------------------------------------------------------------

LIBRARY = text("""
    SELECT id, name, muscle_group FROM public.exercises
    WHERE (user_id IS NULL OR user_id = :me) AND is_archived IS NOT TRUE
      AND equipment = ANY(CAST(:equipment AS text[]))
    ORDER BY user_id NULLS LAST, muscle_group, name LIMIT 250""")


def load_library(database: Database, user: CurrentUser, equipment: Sequence[str]):
    with database.user_session(user) as session:
        goal = load_person(session, user).goal
        library = session.execute(LIBRARY, {"me": user.id, "equipment": list(equipment)}).all()
    if not library:
        raise AppError("no_exercises", "There are no exercises for this equipment. Choose more equipment.", 422)
    return goal, library


def known_days(answer: WeeklyPlanAnswer, library) -> list[PlannedDay]:
    """Names become ids. Unknown and repeated exercises are dropped, and nothing else."""
    by_name = {row.name.strip().casefold(): row for row in library}
    days = []
    for day in answer.days:
        planned = {}
        for item in day.exercises:
            row = by_name.get(item.name.casefold())
            if row and row.id not in planned:
                low, high = sorted((item.reps_min, item.reps_max))
                planned[row.id] = {"exercise_id": row.id, "name": row.name, "muscle_group": MuscleGroup(row.muscle_group),
                                   "sets": item.sets, "reps_min": low, "reps_max": high}
        days.append(PlannedDay(name=day.name, focus=day.focus, exercises=list(planned.values())))
    return days


async def weekly_plan(database: Database, ai: AIService, user: CurrentUser, body: WeeklyPlanRequest) -> WeeklyPlan:
    goal, library = await run_in_threadpool(load_library, database, user, body.equipment)
    names: dict[str, list[str]] = {}
    for row in library:
        names.setdefault(row.muscle_group, []).append(row.name)

    def problem(answer: WeeklyPlanAnswer) -> str | None:
        if len(answer.days) != body.days_per_week:
            return f"Return exactly {body.days_per_week} days."
        if not all(day.exercises for day in known_days(answer, library)):
            return "A day has no exercise from `library`. Copy the names exactly."
        return None

    answer = await ai.ask_json(
        user=user, feature="weekly_plan", schema=WeeklyPlanAnswer, system=load_prompt("weekly_plan"),
        payload={"goal": goal or "general fitness", "days_per_week": body.days_per_week, "library": names}, check=problem)
    return WeeklyPlan(summary=answer.summary, days=known_days(answer, library))
