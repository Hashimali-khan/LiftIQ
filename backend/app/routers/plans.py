from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.schemas.plans import Plan, PlanPreview, PlanRequest
from app.services import plan_service

router = APIRouter(prefix="/plans", tags=["plans"])
User = Annotated[CurrentUser, Depends(get_current_user)]
Db = Annotated[Database, Depends(get_database)]


@router.post("/generate", response_model=Plan)
async def generate(body: PlanRequest, request: Request, user: User, database: Db):
    """Saves and activates a new plan. If the AI fails, the calculated baseline is saved instead."""
    return await plan_service.generate(database, request.app.state.ai, user, body)


@router.get("/preview", response_model=PlanPreview)
def preview(query: Annotated[PlanRequest, Query()], user: User, database: Db):
    """The calculated baseline. Uses no AI and saves nothing."""
    return plan_service.preview(plan_service.load_inputs(database, user), query)


@router.get("/active", response_model=Plan | None)
def active(user: User, database: Db):
    return plan_service.get_active(database, user)


@router.get("", response_model=list[Plan])
def history(user: User, database: Db):
    return plan_service.list_plans(database, user)


@router.post("/{plan_id}/activate", response_model=Plan)
def activate(plan_id: UUID, user: User, database: Db):
    return plan_service.activate(database, user.id, plan_id)
