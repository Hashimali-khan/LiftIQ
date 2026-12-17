import logging

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.errors import AppError
from app.schemas.me import ActivePlan, LatestWeight, MeResponse, Profile

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/me", tags=["me"])


def columns(schema) -> str:
    return ", ".join(schema.model_fields)


PROFILE = text(f"SELECT {columns(Profile)} FROM public.profiles WHERE user_id = :me")
LATEST_WEIGHT = text(f"SELECT {columns(LatestWeight)} FROM public.weight_entries "
                     "WHERE user_id = :me ORDER BY measured_on DESC LIMIT 1")
ACTIVE_PLAN = text(f"SELECT {columns(ActivePlan)} FROM public.nutrition_plans WHERE user_id = :me AND is_active")


@router.get("", response_model=MeResponse)
def get_me(user: CurrentUser = Depends(get_current_user), database: Database = Depends(get_database)):
    try:
        with database.user_session(user) as session:
            profile, weight, plan = (session.execute(query, {"me": user.id}).mappings().one_or_none()
                                     for query in (PROFILE, LATEST_WEIGHT, ACTIVE_PLAN))
    except SQLAlchemyError as exc:
        logger.error("GET /me failed: %s", type(exc).__name__)
        raise AppError("database_unavailable", "The service is temporarily unavailable. Please retry.", 503) from None
    return {"id": user.id, "email": user.email, "profile": profile, "latest_weight": weight, "active_plan": plan}


@router.delete("", status_code=204)
def delete_me(request: Request, user: CurrentUser = Depends(get_current_user)) -> None:
    """Deletes the caller's own account. The id comes from the verified token, never from input."""
    request.app.state.supabase_admin.delete_user(user.id)
