from fastapi import APIRouter, Depends, Request

from app.core.auth import CurrentUser, get_current_user
from app.prompts import load_prompt
from app.schemas.food import MealEstimate, MealRequest

router = APIRouter(prefix="/food", tags=["food"])


@router.post("/estimate", response_model=MealEstimate)
async def estimate(body: MealRequest, request: Request, user: CurrentUser = Depends(get_current_user)):
    """Returns an estimate only. Nothing is saved."""
    return await request.app.state.ai.ask_json(
        user=user, feature="meal_estimate", schema=MealEstimate,
        system=load_prompt("meal_estimate"), payload=body.model_dump())
