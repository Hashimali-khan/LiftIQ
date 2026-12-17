"""Postgres access.

user_session(): for anything that reads or writes a user's own rows. It switches to
the `authenticated` role and sets the JWT claims, so Supabase RLS applies to the
backend too. Queries must STILL filter by user_id: RLS is the second lock.

service_session(): only for server-owned writes (nutrition_plans, reports, ai_logs).
RLS does not protect it, so every statement must be scoped by the verified user id.
"""
import json
from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import Request
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser
from app.core.errors import AppError


def normalise_url(url: str) -> str:
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


class Database:
    def __init__(self, url: str):
        self.engine = create_engine(
            normalise_url(url), pool_pre_ping=True, pool_size=5, max_overflow=5,
            # Supabase's transaction pooler does not support prepared statements.
            connect_args={"prepare_threshold": None, "connect_timeout": 10},
        )

    @contextmanager
    def user_session(self, user: CurrentUser) -> Iterator[Session]:
        claims = json.dumps({"sub": str(user.id), "role": "authenticated", "email": user.email})
        with Session(self.engine) as session, session.begin():
            # Both settings are transaction-local and never leak through the pool.
            session.execute(text("SET LOCAL ROLE authenticated"))
            session.execute(text("SELECT set_config('request.jwt.claims', :claims, true)"), {"claims": claims})
            yield session

    @contextmanager
    def service_session(self) -> Iterator[Session]:
        with Session(self.engine) as session, session.begin():
            yield session


def get_database(request: Request) -> Database:
    database = request.app.state.database
    if database is None:
        raise AppError("database_not_configured", "Set DATABASE_URL on the backend.", 503)
    return database
