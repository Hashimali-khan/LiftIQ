"""Response headers that tell browsers to be strict with the API."""
from fastapi import FastAPI, Request

SECURITY_HEADERS = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",  # browsers ignore it over plain HTTP
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}
# The API returns data only, so nothing in an answer may ever run or be embedded.
# /docs is the one page that needs scripts, so it does not get this header.
API_POLICY = "default-src 'none'; frame-ancestors 'none'"


def add_security_headers(app: FastAPI) -> None:
    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        if request.url.path.startswith("/api/"):
            response.headers.setdefault("Content-Security-Policy", API_POLICY)
            response.headers.setdefault("Cache-Control", "no-store")  # personal data
        return response
