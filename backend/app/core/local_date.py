"""Calendar days in the user's time zone. Postgres decides, so Python and SQL can never disagree."""
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from typing import Annotated

from fastapi import Query
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.core.errors import AppError

INVALID_PARAMETER = "22023"
TimeZone = Annotated[str, Query(min_length=1, max_length=64, description="The user's IANA time zone")]


@contextmanager
def time_zone_errors() -> Iterator[None]:
    """Turns Postgres' "time zone not recognized" into a 422."""
    try:
        yield
    except DBAPIError as exc:
        if getattr(exc.orig, "sqlstate", None) == INVALID_PARAMETER:
            raise AppError("invalid_request", "Unknown time zone.", 422) from None
        raise


def local_today(session: Session, tz: str) -> date:
    with time_zone_errors():
        return session.execute(text("SELECT CAST(now() AT TIME ZONE :tz AS date)"), {"tz": tz}).scalar_one()
