from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import text

from app.core.auth import CurrentUser, get_current_user
from app.core.db import Database, get_database
from app.core.errors import AppError
from app.core.local_date import TimeZone
from app.schemas.reports import Dashboard, Report, ReportSummary
from app.services.dashboard import build_dashboard
from app.services.pdf_report import render_pdf
from app.services.report_builder import get_report, get_stored_report
from app.services.report_summary import summarize

router = APIRouter(prefix="/reports", tags=["reports"])
User = Annotated[CurrentUser, Depends(get_current_user)]
Db = Annotated[Database, Depends(get_database)]
WeekStart = Annotated[date | None, Query(description="Any day of the week. Default: the current week")]
Month = Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}$", description="YYYY-MM. Default: the current month")]

READER = text("SELECT name, unit_pref FROM public.profiles WHERE user_id = :me")


def first_day(month: str | None) -> date | None:
    try:
        return date.fromisoformat(f"{month}-01") if month else None
    except ValueError:
        raise AppError("invalid_request", "Use a month such as 2026-12.", 422) from None


def pdf(database: Database, user: CurrentUser, report: Report) -> Response:
    with database.user_session(user) as session:
        reader = session.execute(READER, {"me": user.id}).one_or_none()
    body = render_pdf(report, name=reader.name if reader else "", unit=(reader and reader.unit_pref) or "kg")
    return Response(body, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="liftiq-{report.period}-{report.start}.pdf"',
        "Cache-Control": "private, no-store"})


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user: User, database: Db, tz: TimeZone = "UTC"):
    return build_dashboard(database, user, tz)


@router.get("/weekly", response_model=Report)
def weekly(user: User, database: Db, start: WeekStart = None, tz: TimeZone = "UTC"):
    return get_report(database, user, "week", start, tz)


@router.get("/monthly", response_model=Report)
def monthly(user: User, database: Db, month: Month = None, tz: TimeZone = "UTC"):
    return get_report(database, user, "month", first_day(month), tz)


# The two fixed paths must stay above /{report_id}/pdf. They also work for unfinished periods, which have no id.
@router.get("/weekly/pdf")
def weekly_pdf(user: User, database: Db, start: WeekStart = None, tz: TimeZone = "UTC"):
    return pdf(database, user, get_report(database, user, "week", start, tz))


@router.get("/monthly/pdf")
def monthly_pdf(user: User, database: Db, month: Month = None, tz: TimeZone = "UTC"):
    return pdf(database, user, get_report(database, user, "month", first_day(month), tz))


@router.get("/{report_id}/pdf")
def stored_pdf(report_id: UUID, user: User, database: Db):
    return pdf(database, user, get_stored_report(database, user, report_id))


@router.post("/{report_id}/summary", response_model=ReportSummary | None)
async def summary(report_id: UUID, request: Request, user: User, database: Db):
    """The AI summary of a finished report, written and stored the first time. Null if the AI is unavailable
    or nothing was logged. A separate call, so the numbers never wait for the AI."""
    return await summarize(database, request.app.state.ai, user, report_id)
