from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.errors import AppError
from app.prompts import load_prompt
from app.schemas.food import FoodSummary, MealEstimate, MealRequest
from app.services.food_summary import food_summary

MAX_SUMMARY_DAYS = 92
router = APIRouter(prefix="/food", tags=["food"])


@router.post("/estimate", response_model=MealEstimate)
async def estimate(body: MealRequest, request: Request, user: CurrentUser = Depends(get_current_user)):
    """Returns an estimate only. Nothing is saved."""
    result = await request.app.state.ai.ask_json(
        user=user, feature="meal_estimate", schema=MealEstimate,
        system=load_prompt("meal_estimate"), payload=body.model_dump())
    if not result.items:
        raise AppError("no_food_found", "No food was recognised. Describe what you ate and how much.", 422)
    return result


@router.get("/summary", response_model=FoodSummary)
def summary(
    start: Annotated[date, Query(alias="from")], end: Annotated[date, Query(alias="to")],
    tz: Annotated[str, Query(min_length=1, max_length=64, description="The user's IANA time zone")] = "UTC",
    user: CurrentUser = Depends(get_current_user), database: Database = Depends(get_database),
):
    """Totals, target and status per day. Days without entries do not count towards adherence."""
    if not 0 <= (end - start).days < MAX_SUMMARY_DAYS:
        raise AppError("invalid_request", f"Choose a range of 1 to {MAX_SUMMARY_DAYS} days.", 422)
    return food_summary(database, user, start, end, tz)
