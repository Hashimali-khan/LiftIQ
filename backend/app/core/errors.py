import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

from app.core.security_headers import SECURITY_HEADERS

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Any failure that is safe to show to the client."""

    def __init__(self, code: str, message: str, status: int):
        super().__init__(code)
        self.code, self.message, self.status = code, message, status


class ProviderError(AppError):
    """An AI provider failure. `retryable` marks timeouts and 5xx responses."""

    def __init__(self, code: str, message: str, status: int, retryable: bool = False):
        super().__init__(code, message, status)
        self.retryable = retryable


# Postgres: undefined table, column or function
MISSING_MIGRATION = {"42P01", "42703", "42883"}
HTTP_CODES = {401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "method_not_allowed"}


def error_response(status: int, code: str, message: str, headers=None) -> JSONResponse:
    return JSONResponse(status_code=status, headers=headers, content={"error": {"code": code, "message": message}})


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(request, exc: AppError):
        return error_response(exc.status, exc.code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        return error_response(422, "invalid_request", "Request does not match the API contract.")

    @app.exception_handler(HTTPException)
    async def http_error(request, exc: HTTPException):
        return error_response(exc.status_code, HTTP_CODES.get(exc.status_code, "http_error"),
                              str(exc.detail), exc.headers)

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request, exc: SQLAlchemyError):
        sqlstate = getattr(getattr(exc, "orig", None), "sqlstate", None)
        logger.error("%s %s failed: %s sqlstate=%s", request.method, request.url.path, type(exc).__name__, sqlstate)
        if sqlstate in MISSING_MIGRATION:
            return error_response(503, "database_outdated", "The database is missing an update. See docs/PROGRESS.md.")
        return error_response(503, "database_unavailable", "The service is temporarily unavailable. Please retry.")

    @app.exception_handler(Exception)
    async def unexpected_error(request, exc):
        # Uvicorn logs the traceback on the server. The client gets no detail.
        # This answer is made outside the middleware, so it needs its own headers.
        return error_response(500, "internal_error", "Something went wrong. Please try again.", SECURITY_HEADERS)
