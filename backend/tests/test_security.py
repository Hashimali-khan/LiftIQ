"""Security rules that hold for the whole API and the whole database (spec A4 and A8)."""
import json
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest
from conftest import USER, for_user, make_client, make_settings
from pydantic import ValidationError
from sqlalchemy import text
from test_reports import MONDAY
from test_reports import ana as reports_ana  # noqa: F401  (used by the fixture below)

from app.core.security_headers import SECURITY_HEADERS
from app.services.ai_service import AIService, Completion, create_provider

APP = Path(__file__).parents[1] / 'app'


# Headers ---------------------------------------------------------------------------------

def has_security_headers(response):
    return all(response.headers.get(name) == value for name, value in SECURITY_HEADERS.items())


def test_every_kind_of_answer_has_the_security_headers():
    client = make_client(signed_in=False)
    answers = {
        200: client.get('/health'), 401: client.get('/api/v1/me'), 404: client.get('/api/v1/nothing'),
        413: client.post('/api/v1/coach/chat', content='x' * 131073),
    }
    for status, response in answers.items():
        assert response.status_code == status and has_security_headers(response), status
    assert answers[401].headers['cache-control'] == 'no-store'
    assert answers[401].headers['content-security-policy'].startswith("default-src 'none'")


def test_a_crash_is_hidden_and_has_the_headers():
    from fastapi.testclient import TestClient
    database = MagicMock()
    database.user_session.side_effect = RuntimeError('private detail')
    client = TestClient(for_user(database, USER).app, raise_server_exceptions=False)
    response = client.get('/api/v1/me')
    assert response.status_code == 500 and has_security_headers(response)
    assert 'private detail' not in response.text


# AI --------------------------------------------------------------------------------------

def test_only_the_ai_service_talks_to_a_provider():
    """ask_json() reserves quota first, so one way in means that no AI call can skip the limit."""
    for path in APP.rglob('*.py'):
        code = path.read_text()
        if path.name not in ('ai_service.py', 'mock_provider.py'):
            assert '.complete(' not in code and 'import genai' not in code and 'import openai' not in code, path


def test_the_mock_ai_is_refused_outside_this_machine():
    with pytest.raises(ValidationError, match='only works with a local Supabase'):
        make_settings(ai_provider='mock', supabase_url='https://project.supabase.co')
    provider = create_provider(make_settings(ai_provider='mock', supabase_url='http://127.0.0.1:55321'))
    assert provider.name == 'mock'


# Every router keeps users apart ----------------------------------------------------------

@pytest.fixture
def ana(reports_ana):  # noqa: F811
    """Ana and Ben of test_reports. Her plan also gets the inputs that /plans returns."""
    targets = {'calories': 2000, 'protein_g': 150, 'carbs_g': 200, 'fat_g': 60, 'fiber_g': 28}
    snapshot = {'sex': 'female', 'age': 28, 'height_cm': 170, 'weight_kg': 80, 'weight_measured_on': '2026-03-01',
                'activity_level': 'light', 'goal_weight_kg': 75,
                'baseline': {**targets, 'bmr': 1600, 'tdee': 2400, 'floor_applied': False}}
    reports_ana.run('UPDATE nutrition_plans SET inputs_snapshot = CAST(:s AS jsonb) WHERE user_id = :me', s=json.dumps(snapshot))
    return reports_ana


# One row per router. `theirs` is something of Ana's that Ben must not find in the answer.
LISTS = {
    'analytics': ('/analytics/exercises', {}, 'Ana press'),
    'coach': ('/coach/suggestions', {'explain': 'false'}, 'Ana press'),
    'food': ('/food/summary', {'from': '2026-03-02', 'to': '2026-03-08'}, '2000'),
    'me': ('/me', {}, '79.9'),
    'plans': ('/plans', {}, 'maintain'),
    'reports': ('/reports/weekly', {'start': MONDAY}, '2320'),
    'weights': ('/weights/trend', {'range': 'all'}, '79.9'),
}


def test_every_router_is_listed_here():
    paths = make_client().app.openapi()['paths']
    assert {path.split('/')[3] for path in paths if path.startswith('/api/')} == set(LISTS)


@pytest.mark.parametrize('router', LISTS)
def test_another_users_data_is_never_in_the_answer(router, ana):
    path, params, theirs = LISTS[router]
    if router == 'coach':  # suggestions look at recent workouts only
        ana.workout(ana.run('SELECT now() - make_interval(days => 3)'), ana.press, [(40, 8)])
    assert theirs in json.dumps(ana.get(path, **params))
    assert theirs not in json.dumps(ana.other.get(path, **params))


def test_ids_of_another_user_do_not_exist(ana):
    report = ana.get('/reports/weekly', start=MONDAY)['id']
    plan = ana.get('/plans')[0]['id']
    ben = ana.other.client
    for method, path in [('GET', f'/analytics/exercise/{ana.press}'), ('GET', f'/coach/suggestions?exercise_id={ana.press}'),
                         ('POST', f'/plans/{plan}/activate'), ('GET', f'/reports/{report}/pdf'),
                         ('POST', f'/reports/{report}/summary')]:
        assert ben.request(method, f'/api/v1{path}').status_code == 404, path


def test_all_ai_features_share_one_limit(ana):
    """After the last request, chat, meals and the weekly plan say 429. Features with a fallback still work."""
    provider = MagicMock(model='m', complete=AsyncMock(return_value=Completion('{}')))
    provider.name = 'fake'
    service = ana.client.app.state.ai = AIService(provider, ana.client.app.state.ai.usage_log)
    for _ in range(service.usage_log.hourly):
        service.usage_log.reserve(ana.user.id, 'test', 'fake', 'm')
    for path, body in [('/coach/chat', {'message': 'hi'}), ('/food/estimate', {'text': 'rice'}),
                       ('/coach/weekly-plan', {'days_per_week': 1, 'equipment': ['barbell']})]:
        response = ana.client.post('/api/v1' + path, json=body)
        assert (response.status_code, response.json()['error']['code']) == (429, 'rate_limited'), path
    report = ana.get('/reports/weekly', start=MONDAY)['id']
    assert ana.client.post(f'/api/v1/reports/{report}/summary').json() is None
    assert ana.client.get('/api/v1/coach/suggestions').status_code == 200
    provider.complete.assert_not_called()


# The database ----------------------------------------------------------------------------

TABLES = text("""
    SELECT c.relname, c.relrowsecurity,
           (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies,
           has_table_privilege('authenticated', c.oid, 'SELECT') AS readable
    FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')""")
SERVER_ONLY = {'ai_logs', 'coach_notes'}


def test_every_table_has_rls(test_database):
    with test_database.service_session() as s:
        tables = {row.relname: row for row in s.execute(TABLES)}
    assert len(tables) >= 16
    assert [name for name, row in tables.items() if not row.relrowsecurity] == []
    # A table without a policy shows nothing. That is only intended for the server's own tables.
    assert {name for name, row in tables.items() if row.policies == 0} == SERVER_ONLY
    assert not any(tables[name].readable for name in SERVER_ONLY)


def test_visitors_without_an_account_see_no_rows(test_database, two_users):
    with test_database.service_session() as s:
        names = [row.relname for row in s.execute(TABLES)]
        s.execute(text("INSERT INTO weight_entries (user_id, weight_kg) VALUES (:u, 80)"), {'u': two_users[0].id})
    for name in names:
        with test_database.service_session() as s:
            readable = s.execute(text("SELECT has_table_privilege('anon', CAST(:t AS text), 'SELECT')"), {'t': f'public.{name}'}).scalar_one()
            if not readable:
                continue
            s.execute(text('SET LOCAL ROLE anon'))
            own_rows = 'WHERE user_id IS NOT NULL' if name == 'exercises' else ''  # the presets are public
            assert s.execute(text(f'SELECT count(*) FROM public.{name} {own_rows}')).scalar_one() == 0, name


def test_definer_functions_are_safe(test_database):
    """SECURITY DEFINER skips RLS, so these need a fixed search_path and must be closed to visitors."""
    with test_database.service_session() as s:
        functions = s.execute(text("""
            SELECT p.proname, p.proconfig, has_function_privilege('anon', p.oid, 'EXECUTE') AS open,
                   p.prorettype = 'trigger'::regtype AS is_trigger
            FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef""")).all()
    assert {f.proname for f in functions} >= {'log_workout_set', 'forget_reports', 'handle_new_user'}
    for f in functions:
        assert any(setting.startswith('search_path=') for setting in f.proconfig or []), f.proname
        assert f.is_trigger or not f.open, f.proname  # a trigger function cannot be called directly


@pytest.mark.parametrize('role', ['anon', 'authenticated'])
def test_internal_functions_cannot_be_called(test_database, role):
    """Migration 11. A trigger function does not belong in the API, even if calling it would fail."""
    with test_database.service_session() as s:
        allowed = s.execute(text("SELECT has_function_privilege(:role, 'public.handle_new_user()', 'EXECUTE')"),
                            {'role': role}).scalar_one()
    assert not allowed


@pytest.mark.parametrize('table,columns', [
    ('workout_exercises', 'exercise_id'), ('workout_exercises', 'session_id'), ('workout_sets', 'workout_exercise_id'),
    ('workout_sessions', 'user_id, started_at'), ('food_entries', 'user_id, eaten_on'),
    ('weight_entries', 'user_id, measured_on'), ('water_entries', 'user_id, drank_on'), ('exercises', 'user_id'),
    ('ai_logs', 'user_id, created_at'), ('nutrition_plans', 'user_id, created_at'),
    ('nutrition_plan_activations', 'user_id, activated_at'), ('reports', 'user_id, period, period_start'),
])
def test_planned_indexes_exist(test_database, table, columns):
    with test_database.service_session() as s:
        found = s.execute(text("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = :t"),
                          {'t': table}).scalars().all()
    assert any(f"({columns}" in definition.replace(' DESC', '') for definition in found), found
