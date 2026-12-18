from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request

from app.coach_config import MAX_EXERCISES
from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.local_date import TimeZone
from app.schemas.coach import CoachReply, CoachRequest, PlateauAlert, Suggestion, WeeklyPlan, WeeklyPlanRequest
from app.services import coach_service

router = APIRouter(prefix="/coach", tags=["coach"])
User = Annotated[CurrentUser, Depends(get_current_user)]
Db = Annotated[Database, Depends(get_database)]
Explain = Annotated[bool, Query(description="False: never ask the AI. Returns today's stored note or the rule's own text")]


@router.get("/suggestions", response_model=list[Suggestion])
async def suggestions(
    request: Request, user: User, database: Db, tz: TimeZone = "UTC", explain: Explain = True,
    exercise_id: Annotated[list[UUID], Query(max_length=MAX_EXERCISES, description="Default: everything trained recently")] = [],
):
    """The next target of each exercise. Exercises without a finished workout are left out."""
    return await coach_service.suggestions(database, request.app.state.ai, user, tz, exercise_id, explain)


@router.get("/plateaus", response_model=list[PlateauAlert])
async def plateaus(request: Request, user: User, database: Db, tz: TimeZone = "UTC", explain: Explain = True):
    """Lifts and body weight that have stalled. Only these are sent to the AI."""
    return await coach_service.plateaus(database, request.app.state.ai, user, tz, explain)


@router.post("/chat", response_model=CoachReply)
async def chat(body: CoachRequest, request: Request, user: User, database: Db, tz: TimeZone = "UTC"):
    return await coach_service.chat(database, request.app.state.ai, user, tz, body)


@router.post("/weekly-plan", response_model=WeeklyPlan)
async def weekly_plan(body: WeeklyPlanRequest, request: Request, user: User, database: Db):
    """Saves nothing. The app stores the days the user wants as workout templates."""
    return await coach_service.weekly_plan(database, request.app.state.ai, user, body)
