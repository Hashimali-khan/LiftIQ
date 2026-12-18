import logging

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.auth import TokenVerifier
from app.core.config import Settings
from app.core.db import Database
from app.core.errors import error_response, register_error_handlers
from app.core.rate_limit import DatabaseUsageLog, MemoryUsageLog
from app.core.security_headers import add_security_headers
from app.routers import analytics, coach, food, health, me, plans, reports, weights
from app.services.ai_service import AIService, create_provider
from app.services.supabase_admin import SupabaseAdmin

MAX_BODY_BYTES = 131072
logger = logging.getLogger("uvicorn.error")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(title="LiftIQ API", description="Compute and AI layer. Every /api/v1 route needs a Supabase access token.")

    database_url = settings.database_url.get_secret_value()
    limits = (settings.ai_hourly_limit, settings.ai_daily_limit)
    app.state.database = Database(database_url) if database_url else None
    if app.state.database is None:
        logger.warning("DATABASE_URL is not set: AI limits are kept in memory and reset on restart.")
    usage_log = DatabaseUsageLog(app.state.database, *limits) if app.state.database else MemoryUsageLog(*limits)
    app.state.verifier = TokenVerifier(settings)
    app.state.supabase_admin = SupabaseAdmin(settings)
    app.state.ai = AIService(create_provider(settings), usage_log)

    app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins,
                       allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                       allow_headers=["Content-Type", "Authorization"])

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        # Bound streamed bodies as well as requests with Content-Length.
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            chunks, size = [], 0
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_BODY_BYTES:
                    return error_response(413, "body_too_large", "Request body is too large.")
                chunks.append(chunk)
            request._body = b"".join(chunks)
        return await call_next(request)

    add_security_headers(app)  # added last, so it also covers the answers of the middleware above
    register_error_handlers(app)
    app.include_router(health.router)
    v1 = APIRouter(prefix="/api/v1")
    for area in (analytics, coach, food, me, plans, reports, weights):
        v1.include_router(area.router)
    app.include_router(v1)
    return app


app = create_app()
