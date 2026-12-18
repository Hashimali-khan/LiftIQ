"""Per-user AI limits.

A request is reserved as a `pending` row before the model is called and completed
afterwards. Reservations are serialised per user, so parallel requests cannot slip
past the limit. Failed calls count too, because they can still cost money.
"""
import logging
import threading
import time
from dataclasses import dataclass
from typing import Protocol
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.db import Database
from app.core.errors import AppError

logger = logging.getLogger(__name__)
HOUR, DAY = 3600, 86400


@dataclass
class Usage:
    status: str
    latency_ms: int
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class UsageLog(Protocol):
    def reserve(self, user_id: UUID, feature: str, provider: str, model: str) -> UUID: ...
    def finish(self, log_id: UUID, usage: Usage) -> None: ...


def check_limits(last_hour: int, last_day: int, hourly: int, daily: int) -> None:
    if last_hour >= hourly:
        raise AppError("rate_limited", f"You have used your {hourly} AI requests for this hour. Try again later.", 429)
    if last_day >= daily:
        raise AppError("rate_limited", f"You have used your {daily} AI requests for today. Try again tomorrow.", 429)


class DatabaseUsageLog:
    def __init__(self, database: Database, hourly: int, daily: int):
        self.database, self.hourly, self.daily = database, hourly, daily

    def reserve(self, user_id, feature, provider, model):
        try:
            with self.database.service_session() as session:
                session.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
                                {"key": f"ai:{user_id}"})
                counts = session.execute(text(
                    "SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS last_hour, "
                    "count(*) AS last_day FROM public.ai_logs "
                    "WHERE user_id = :user_id AND created_at > now() - interval '1 day'"),
                    {"user_id": user_id}).one()
                check_limits(counts.last_hour, counts.last_day, self.hourly, self.daily)
                return session.execute(text(
                    "INSERT INTO public.ai_logs (user_id, feature, provider, model) "
                    "VALUES (:user_id, :feature, :provider, :model) RETURNING id"),
                    {"user_id": user_id, "feature": feature, "provider": provider, "model": model}).scalar_one()
        except SQLAlchemyError as exc:
            # Fail closed: without the log, AI spending would be unlimited.
            logger.error("AI usage log unavailable: %s", type(exc).__name__)
            raise AppError("database_unavailable", "The service is temporarily unavailable. Please retry.", 503) from None

    def finish(self, log_id, usage):
        try:
            with self.database.service_session() as session:
                session.execute(text(
                    "UPDATE public.ai_logs SET status = :status, latency_ms = :latency_ms, "
                    "prompt_tokens = :prompt_tokens, completion_tokens = :completion_tokens WHERE id = :id"),
                    {"id": log_id, **vars(usage)})
        except SQLAlchemyError as exc:
            # The answer already exists, and the reservation still counts.
            logger.error("AI usage log not completed: %s", type(exc).__name__)


class MemoryUsageLog:
    """Development fallback when DATABASE_URL is not set. Resets on restart."""

    def __init__(self, hourly: int, daily: int):
        self.hourly, self.daily = hourly, daily
        self.calls: dict[UUID, list[float]] = {}
        self.lock = threading.Lock()

    def reserve(self, user_id, feature, provider, model):
        now = time.time()
        with self.lock:
            recent = [t for t in self.calls.get(user_id, []) if t > now - DAY]
            check_limits(sum(t > now - HOUR for t in recent), len(recent), self.hourly, self.daily)
            self.calls[user_id] = [*recent, now]
        return uuid4()

    def finish(self, log_id, usage):
        logger.info("AI call status=%s latency_ms=%s", usage.status, usage.latency_ms)
