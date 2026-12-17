import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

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

    @app.exception_handler(Exception)
    async def unexpected_error(request, exc):
        # Uvicorn logs the traceback on the server. The client gets no detail.
        return error_response(500, "internal_error", "Something went wrong. Please try again.")
