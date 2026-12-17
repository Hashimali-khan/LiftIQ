"""Builds, stores and activates nutrition plans."""
import json
from dataclasses import asdict, dataclass
from datetime import date
from uuid import UUID

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.errors import AppError, ProviderError
from app.prompts import load_prompt
from app.schemas.plans import Plan, PlanAnswer, PlanPreview, PlanRequest, PlanSnapshot, PlanTargets
from app.services.ai_service import AIService
from app.services.nutrition_calc import CALORIE_FLOOR, Goal, Person, age_on, baseline_plan, plan_problem

# The baseline is ready at once, so do not keep the user waiting for a slow model.
AI_DEADLINE_SECONDS = 25
HISTORY_LIMIT = 50
LB_PER_KG = 2.2046226218

COLUMNS = ", ".join(Plan.model_fields)
INPUTS = text("""
    SELECT p.sex, p.date_of_birth, p.height_cm, p.activity_level, p.goal_weight_kg, p.unit_pref,
           w.weight_kg, w.measured_on
    FROM public.profiles p
    LEFT JOIN LATERAL (
        SELECT weight_kg, measured_on FROM public.weight_entries
        WHERE user_id = :me ORDER BY measured_on DESC LIMIT 1
    ) w ON true
    WHERE p.user_id = :me""")

TIPS: dict[Goal, list[str]] = {
    "fat_loss": [
        "Have a protein food such as eggs, chicken, fish, daal or yogurt at every meal.",
        "Fill half your plate with vegetables or salad. They add fiber and very few calories.",
        "Measure cooking oil and ghee with a spoon. They are easy to underestimate.",
    ],
    "muscle_gain": [
        "Split your protein over 3 to 5 meals.",
        "Add calories with simple extras such as milk, nuts, rice or an extra roti.",
        "Weigh yourself a few mornings a week and compare weekly averages.",
    ],
    "maintain": [
        "Keep meal times regular, so your daily total stays steady.",
        "Have a protein food at every meal.",
        "Weigh yourself about once a week to notice slow changes early.",
    ],
    "recomp": [
        "Protein matters most here. Have some at every meal.",
        "Train with progressively heavier sets. The training drives the change.",
        "Expect your weight to change slowly, and watch your lifts as well.",
    ],
}


@dataclass(frozen=True)
class Inputs:
    person: Person
    weight_measured_on: date
    goal_weight_kg: float | None
    unit: str


def load_inputs(database: Database, user: CurrentUser) -> Inputs:
    with database.user_session(user) as session:
        row = session.execute(INPUTS, {"me": user.id}).one_or_none()
    if row is None or None in (row.sex, row.date_of_birth, row.height_cm, row.activity_level, row.weight_kg):
        raise AppError("profile_incomplete",
                       "Add your sex, date of birth, height, activity level and a weigh-in first.", 422)
    return Inputs(
        person=Person(row.sex, age_on(row.date_of_birth, date.today()), float(row.height_cm),
                      float(row.weight_kg), row.activity_level),
        weight_measured_on=row.measured_on,
        goal_weight_kg=None if row.goal_weight_kg is None else float(row.goal_weight_kg),
        unit=row.unit_pref or "kg")


def preview(inputs: Inputs, request: PlanRequest) -> PlanPreview:
    return PlanPreview(**asdict(baseline_plan(inputs.person, request.goal, request.pace_kg_per_week)))


def pace_text(pace_kg: float, unit: str) -> str:
    return f"{round(pace_kg * LB_PER_KG if unit == 'lb' else pace_kg, 2):g} {unit} per week"


def template_explanation(request: PlanRequest, baseline: PlanPreview, unit: str) -> str:
    parts = [f"At your activity level you use about {baseline.tdee} kcal a day."]
    pace = pace_text(request.pace_kg_per_week, unit)
    if baseline.floor_applied:
        parts.append(f"Your goal would need less than {baseline.calories} kcal. That is the lowest target we set, "
                     "so progress will be slower than the pace you chose.")
    else:
        parts.append({
            "fat_loss": f"Eating {baseline.calories} kcal leaves a deficit aimed at losing about {pace}.",
            "muscle_gain": f"Eating {baseline.calories} kcal gives a surplus aimed at gaining about {pace}.",
            "maintain": f"Eating {baseline.calories} kcal is meant to keep your weight steady.",
            "recomp": f"Eating {baseline.calories} kcal is a small deficit of about 10%.",
        }[request.goal])
    parts.append(f"{baseline.protein_g} g of protein supports your muscles, and carbs and fat supply the rest.")
    return " ".join(parts)


def cautions(person: Person, goal: Goal) -> list[str]:
    """Shown first whoever wrote the plan, so they never depend on the model."""
    found = []
    if person.age < 18:
        found.append("You are under 18. Check this plan with a parent and a doctor before you follow it.")
    if goal == "fat_loss" and person.weight_kg / (person.height_cm / 100) ** 2 < 18.5:
        found.append("Your weight is already low for your height. Talk to a doctor before you try to lose more.")
    return found


async def ask_for_plan(ai: AIService, user: CurrentUser, inputs: Inputs, request: PlanRequest,
                       baseline: PlanPreview) -> PlanAnswer | None:
    """The AI's version of the plan, or None if there is no acceptable answer."""
    person = inputs.person
    payload = {
        "person": {**asdict(person), "goal_weight_kg": inputs.goal_weight_kg},
        "goal": request.goal,
        "pace": pace_text(request.pace_kg_per_week, inputs.unit) if request.pace_kg_per_week else None,
        "baseline": baseline.model_dump(),
        "limits": {
            "calories": [max(round(baseline.calories * 0.9), CALORIE_FLOOR[person.sex]), round(baseline.calories * 1.1)],
            "protein_g": [round(baseline.protein_g * 0.9), round(baseline.protein_g * 1.1)],
            "fat_g": [round(baseline.calories * 0.20 / 9), round(baseline.calories * 0.35 / 9)],
            "fiber_g": [round(baseline.fiber_g * 0.75), round(baseline.fiber_g * 1.25)],
        },
    }
    try:
        return await ai.ask_json(
            user=user, feature="nutrition_plan", schema=PlanAnswer, system=load_prompt("nutrition_plan"),
            payload=payload, check=lambda answer: plan_problem(answer, baseline, person.sex),
            deadline_seconds=AI_DEADLINE_SECONDS)
    except ProviderError:
        return None
    except AppError as exc:
        # A user who has used up the AI limit can still change their goal.
        if exc.code == "rate_limited":
            return None
        raise


async def generate(database: Database, ai: AIService, user: CurrentUser, request: PlanRequest) -> Plan:
    inputs = await run_in_threadpool(load_inputs, database, user)
    baseline = preview(inputs, request)
    answer = await ask_for_plan(ai, user, inputs, request, baseline)
    source = "ai" if answer else "baseline"
    if answer is None:
        answer = PlanAnswer(**baseline.model_dump(include=set(PlanTargets.model_fields)),
                            explanation=template_explanation(request, baseline, inputs.unit),
                            tips=TIPS[request.goal])
    snapshot = PlanSnapshot(**asdict(inputs.person), weight_measured_on=inputs.weight_measured_on,
                            goal_weight_kg=inputs.goal_weight_kg, baseline=baseline)
    values = {
        **request.model_dump(), **answer.model_dump(), "bmr": baseline.bmr, "tdee": baseline.tdee,
        "tips": json.dumps(cautions(inputs.person, request.goal) + answer.tips),
        "source": source, "inputs_snapshot": snapshot.model_dump_json(),
    }
    return await run_in_threadpool(save_active, database, user.id, values)


# Plans are server-owned, so the writes below use the service session: every statement
# must be scoped by the verified user id.

def lock_plans(session: Session, user_id: UUID) -> None:
    """Two requests at once would otherwise both try to become the one active plan."""
    session.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"plan:{user_id}"})


def deactivate(session: Session, user_id: UUID) -> None:
    session.execute(text("UPDATE public.nutrition_plans SET is_active = false WHERE user_id = :me AND is_active"),
                    {"me": user_id})


def save_goal(session: Session, user_id: UUID, plan: Plan) -> None:
    """The profile always shows the goal of the active plan."""
    session.execute(text("UPDATE public.profiles SET goal = :goal, pace_kg_per_week = :pace, updated_at = now() "
                         "WHERE user_id = :me"),
                    {"me": user_id, "goal": plan.goal, "pace": plan.pace_kg_per_week})


def save_active(database: Database, user_id: UUID, values: dict) -> Plan:
    with database.service_session() as session:
        lock_plans(session, user_id)
        deactivate(session, user_id)
        row = session.execute(text(f"""
            INSERT INTO public.nutrition_plans
                (user_id, goal, pace_kg_per_week, bmr, tdee, calories, protein_g, carbs_g, fat_g, fiber_g,
                 explanation, tips, source, inputs_snapshot, is_active)
            VALUES (:me, :goal, :pace_kg_per_week, :bmr, :tdee, :calories, :protein_g, :carbs_g, :fat_g, :fiber_g,
                    :explanation, CAST(:tips AS jsonb), :source, CAST(:inputs_snapshot AS jsonb), true)
            RETURNING {COLUMNS}"""), {**values, "me": user_id}).mappings().one()
        plan = Plan(**row)
        save_goal(session, user_id, plan)
    return plan


def activate(database: Database, user_id: UUID, plan_id: UUID) -> Plan:
    with database.service_session() as session:
        lock_plans(session, user_id)
        row = session.execute(text(f"SELECT {COLUMNS} FROM public.nutrition_plans WHERE id = :id AND user_id = :me"),
                              {"id": plan_id, "me": user_id}).mappings().one_or_none()
        if row is None:
            raise AppError("not_found", "This plan does not exist.", 404)
        plan = Plan(**row)
        if not plan.is_active:
            deactivate(session, user_id)
            session.execute(text("UPDATE public.nutrition_plans SET is_active = true WHERE id = :id AND user_id = :me"),
                            {"id": plan_id, "me": user_id})
            plan.is_active = True
            save_goal(session, user_id, plan)
    return plan


def get_active(database: Database, user: CurrentUser) -> Plan | None:
    with database.user_session(user) as session:
        row = session.execute(text(f"SELECT {COLUMNS} FROM public.nutrition_plans WHERE user_id = :me AND is_active"),
                              {"me": user.id}).mappings().one_or_none()
    return Plan(**row) if row else None


def list_plans(database: Database, user: CurrentUser) -> list[Plan]:
    with database.user_session(user) as session:
        rows = session.execute(text(f"SELECT {COLUMNS} FROM public.nutrition_plans WHERE user_id = :me "
                                    "ORDER BY created_at DESC, id LIMIT :limit"),
                               {"me": user.id, "limit": HISTORY_LIMIT}).mappings().all()
    return [Plan(**row) for row in rows]
