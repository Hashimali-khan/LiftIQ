import time
from contextlib import contextmanager
from unittest.mock import MagicMock, patch

import httpx
import pytest
from conftest import SUPABASE_URL, USER, make_client, make_token
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.core.auth import get_current_user
from app.core.db import get_database

ADMIN_CALL = 'app.services.supabase_admin.httpx.delete'
KEY = 'test-service-role-key'


def for_user(test_database, user):
    client = make_client()
    client.app.dependency_overrides[get_current_user] = lambda: user
    client.app.dependency_overrides[get_database] = lambda: test_database
    return client


@pytest.mark.parametrize('method', ['GET', 'DELETE'])
@pytest.mark.parametrize('headers', [
    {}, {'Authorization': 'Bearer nonsense'},
    {'Authorization': 'Bearer ' + make_token(exp=int(time.time()) - 10)},
])
def test_me_requires_a_valid_token(method, headers):
    with patch(ADMIN_CALL) as call:
        response = make_client(signed_in=False, supabase_service_role_key=KEY).request(method, '/api/v1/me', headers=headers)
    assert response.status_code == 401
    call.assert_not_called()


def test_delete_removes_only_the_caller():
    client = make_client(signed_in=False, supabase_service_role_key=KEY)
    with patch(ADMIN_CALL, return_value=httpx.Response(200, json={})) as call:
        # Anything the client sends besides the token is ignored.
        response = client.request('DELETE', '/api/v1/me?user_id=someone-else', json={'user_id': 'someone-else'},
                                  headers={'Authorization': 'Bearer ' + make_token()})
    assert response.status_code == 204
    assert response.content == b''
    call.assert_called_once()
    assert call.call_args.args == (f'{SUPABASE_URL}/auth/v1/admin/users/{USER.id}',)
    assert call.call_args.kwargs['headers'] == {'apikey': KEY, 'Authorization': f'Bearer {KEY}'}


def test_delete_can_be_retried_after_the_user_is_gone():
    with patch(ADMIN_CALL, return_value=httpx.Response(404, json={})):
        assert make_client(supabase_service_role_key=KEY).delete('/api/v1/me').status_code == 204


@pytest.mark.parametrize('result', [
    httpx.Response(401, text='private detail'), httpx.Response(500, text='private detail'),
    httpx.ConnectError('private detail'), httpx.ReadTimeout('private detail'),
])
def test_delete_failure_is_reported_without_details(result):
    kwargs = {'side_effect': result} if isinstance(result, Exception) else {'return_value': result}
    with patch(ADMIN_CALL, **kwargs):
        response = make_client(supabase_service_role_key=KEY).delete('/api/v1/me')
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'account_deletion_failed'
    assert 'private detail' not in response.text and KEY not in response.text


def test_delete_without_a_service_key():
    with patch(ADMIN_CALL) as call:
        response = make_client().delete('/api/v1/me')
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'account_deletion_not_configured'
    call.assert_not_called()


def test_get_me_without_a_database():
    assert make_client().get('/api/v1/me').status_code == 503


def test_get_me_database_failure_hides_details():
    @contextmanager
    def broken(user):
        raise OperationalError('SELECT private', {}, Exception('private detail'))
        yield
    client = make_client()
    client.app.dependency_overrides[get_database] = lambda: MagicMock(user_session=broken)
    response = client.get('/api/v1/me')
    assert response.status_code == 503
    assert 'private' not in response.text


def test_get_me_returns_only_the_callers_data(test_database, two_users):
    a, b = two_users
    with test_database.service_session() as s:
        s.execute(text("UPDATE profiles SET name = 'Ana', height_cm = 170.5, unit_pref = 'lb' WHERE user_id = :u"), {'u': a.id})
        s.execute(text("INSERT INTO weight_entries (user_id, measured_on, weight_kg) "
                       "VALUES (:u, '2026-01-01', 81), (:u, '2026-01-02', 80.25)"), {'u': a.id})
        s.execute(text("INSERT INTO nutrition_plans (user_id, goal, bmr, tdee, calories, protein_g, carbs_g, fat_g, "
                       "fiber_g, source, is_active) VALUES (:u, 'maintain', 1600, 2400, 2400, 150, 270, 80, 34, 'baseline', true), "
                       "(:u, 'recomp', 1600, 2400, 2160, 160, 200, 80, 30, 'ai', false)"), {'u': a.id})

    mine = for_user(test_database, a).get('/api/v1/me').json()
    assert mine['id'] == str(a.id) and mine['email'] == a.email
    assert mine['profile']['name'] == 'Ana'
    assert mine['profile']['height_cm'] == 170.5  # a number, not a Decimal string
    assert mine['latest_weight'] == {'measured_on': '2026-01-02', 'weight_kg': 80.25}
    assert mine['active_plan']['calories'] == 2400

    theirs = for_user(test_database, b).get('/api/v1/me').json()
    assert theirs['id'] == str(b.id)
    assert theirs['latest_weight'] is None and theirs['active_plan'] is None


def test_deleting_the_auth_user_cascades(test_database, two_users):
    """Includes a custom exercise used in a workout, whose foreign key is ON DELETE RESTRICT."""
    a, b = two_users
    with test_database.service_session() as s:
        for u in two_users:
            p = {'u': u.id}
            exercise = s.execute(text("INSERT INTO exercises (user_id, name, muscle_group, equipment, movement_type) "
                                      "VALUES (:u, 'Mine', 'chest', 'barbell', 'push') RETURNING id"), p).scalar_one()
            workout = s.execute(text("INSERT INTO workout_sessions (user_id, name) VALUES (:u, 'Push') RETURNING id"), p).scalar_one()
            s.execute(text("INSERT INTO workout_exercises (session_id, user_id, exercise_id) VALUES (:s, :u, :e)"),
                      {**p, 's': workout, 'e': exercise})
            s.execute(text("INSERT INTO weight_entries (user_id, weight_kg) VALUES (:u, 80)"), p)
    with test_database.service_session() as s:
        s.execute(text('DELETE FROM auth.users WHERE id = :u'), {'u': a.id})
    with test_database.service_session() as s:
        for table in ('profiles', 'exercises', 'workout_sessions', 'workout_exercises', 'weight_entries'):
            count = text(f'SELECT count(*) FROM {table} WHERE user_id = :u')
            assert s.execute(count, {'u': a.id}).scalar_one() == 0, table
            assert s.execute(count, {'u': b.id}).scalar_one() == 1, table
