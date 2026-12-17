"""The AI summary of a finished report. The numbers come from report_builder; the AI only words them."""
from uuid import UUID

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text

from app.coach_config import SUMMARY_DEADLINE_SECONDS
from app.core.auth import CurrentUser
from app.core.db import Database
from app.prompts import load_prompt
from app.schemas.reports import Report, ReportSummary
from app.services.ai_service import AIService
from app.services.fact_check import number_problem, numbers_of
from app.services.pdf_report import stat_rows
from app.services.report_builder import get_stored_report
from app.services.units import Units

UNIT = text("SELECT unit_pref FROM public.profiles WHERE user_id = :me")
# An edit during the AI call may have rebuilt the report. A summary of the old numbers must not be stored.
SAVE = text("UPDATE public.reports SET ai_summary = :summary "
            "WHERE id = :id AND user_id = :me AND metrics = CAST(:metrics AS jsonb) RETURNING id")


def summary_facts(report: Report, unit: str) -> dict:
    """The table of the PDF, already rounded and in the user's unit, so the AI has nothing to calculate."""
    units = Units(unit)
    return {
        "period": f"{report.period} from {report.start} to {report.end}",
        "metrics": {label: {"this_period": now, "period_before": before, "change": change}
                    for label, now, before, change in stat_rows(report, units)},
        "volume_by_muscle_group": {m.muscle_group.value: units.text(m.volume_kg, 0) for m in report.metrics.muscles},
    }


def has_data(report: Report) -> bool:
    now = report.metrics.current
    return now.sessions + now.logged_food_days + now.weigh_ins > 0


def load(database: Database, user: CurrentUser, report_id: UUID) -> tuple[Report, str]:
    report = get_stored_report(database, user, report_id)
    with database.user_session(user) as session:
        unit = session.execute(UNIT, {"me": user.id}).scalar_one_or_none()
    return report, unit or "kg"


def save(database: Database, user: CurrentUser, report: Report, summary: ReportSummary) -> bool:
    with database.service_session() as session:
        return session.execute(SAVE, {
            "summary": summary.model_dump_json(), "id": report.id, "me": user.id,
            "metrics": report.metrics.model_dump_json()}).one_or_none() is not None


async def summarize(database: Database, ai: AIService, user: CurrentUser, report_id: UUID) -> ReportSummary | None:
    report, unit = await run_in_threadpool(load, database, user, report_id)
    if report.ai_summary or not has_data(report):
        return report.ai_summary
    facts = summary_facts(report, unit)
    known = numbers_of(facts)
    summary = await ai.try_json(
        user=user, feature="report_summary", schema=ReportSummary, system=load_prompt("report_summary"), payload=facts,
        check=lambda answer: number_problem([answer.summary, *answer.wins, *answer.focus_areas], known),
        deadline_seconds=SUMMARY_DEADLINE_SECONDS)
    if summary is None or not await run_in_threadpool(save, database, user, report, summary):
        return None
    return summary
