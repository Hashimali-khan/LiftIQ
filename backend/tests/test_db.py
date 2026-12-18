"""Needs TEST_DATABASE_URL: a disposable Supabase-like database with all migrations applied."""
import pytest
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from app.core.db import normalise_url
from app.core.errors import AppError
from app.core.rate_limit import DatabaseUsageLog, Usage


def test_normalise_url():
    for prefix in ('postgres://', 'postgresql://', 'postgresql+psycopg://'):
        assert normalise_url(prefix + 'u:p@h/db') == 'postgresql+psycopg://u:p@h/db'


def test_user_session_applies_rls(test_database, two_users):
    a, b = two_users
    with test_database.user_session(a) as s:
        s.execute(text("INSERT INTO water_entries (user_id, drank_on, ml) VALUES (:u, '2026-01-01', 250)"), {'u': a.id})
    # No user filter on purpose: RLS alone must hide the row.
    with test_database.user_session(b) as s:
        assert s.execute(text('SELECT count(*) FROM water_entries')).scalar_one() == 0
    with test_database.user_session(a) as s:
        assert s.execute(text('SELECT count(*) FROM water_entries')).scalar_one() == 1


def test_role_does_not_leak_between_transactions(test_database, two_users):
    with test_database.user_session(two_users[0]) as s:
        assert s.execute(text('SELECT current_user')).scalar_one() == 'authenticated'
    with test_database.service_session() as s:
        assert s.execute(text('SELECT current_user')).scalar_one() != 'authenticated'
        assert not s.execute(text("SELECT current_setting('request.jwt.claims', true)")).scalar_one()


def test_users_cannot_read_ai_logs(test_database, two_users):
    with pytest.raises(ProgrammingError):
        with test_database.user_session(two_users[0]) as s:
            s.execute(text('SELECT * FROM ai_logs'))


def test_usage_log_limits_and_records(test_database, two_users):
    a, b = two_users
    log = DatabaseUsageLog(test_database, hourly=1, daily=5)
    log_id = log.reserve(a.id, 'coach_chat', 'gemini', 'm')
    log.finish(log_id, Usage('ok', 12, 3, 4))
    with pytest.raises(AppError) as exc:
        log.reserve(a.id, 'coach_chat', 'gemini', 'm')
    assert exc.value.status == 429
    log.reserve(b.id, 'coach_chat', 'gemini', 'm')
    with test_database.service_session() as s:
        row = s.execute(text('SELECT status, latency_ms, prompt_tokens FROM ai_logs WHERE id = :id'), {'id': log_id}).one()
    assert tuple(row) == ('ok', 12, 3)
