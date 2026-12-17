from fastapi import APIRouter, Depends, Request

from app.core.auth import CurrentUser, get_current_user
from app.prompts import load_prompt
from app.schemas.coach import CoachRequest, CoachResponse

router = APIRouter(prefix="/coach", tags=["coach"])


@router.post("/chat", response_model=CoachResponse)
async def chat(body: CoachRequest, request: Request, user: CurrentUser = Depends(get_current_user)):
    return await request.app.state.ai.ask_json(
        user=user, feature="coach_chat", schema=CoachResponse,
        system=load_prompt("coach_chat"), payload=body.model_dump())
