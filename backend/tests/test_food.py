import json
from unittest.mock import MagicMock
from uuid import UUID

import pytest
from conftest import USER, for_user, make_client
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from test_ai_service import FakeProvider

from app.core.errors import ProviderError
from app.services.ai_service import Completion

ROTI = dict(name='2 rotis', weight_g=80, calories=240, protein_g=8, carbs_g=46, fat_g=3, fiber_g=5)
RANGE = {'from': '2026-01-01', 'to': '2026-01-07'}


def estimate(*results, body=None, **settings):
    database = MagicMock()
    client = for_user(database, USER, **settings)
    provider = client.app.state.ai.provider = FakeProvider(*results)
    response = client.post('/api/v1/food/estimate', json=body or {'text': '2 rotis'})
    assert not database.mock_calls  # an estimate never touches the food log
    return response, provider


def test_estimate_returns_items_and_writes_nothing():
    response, _ = estimate(Completion(json.dumps({'items': [ROTI]})))
    assert response.status_code == 200
    assert response.json() == {'items': [ROTI]}


@pytest.mark.parametrize('body', [{'text': ''}, {'text': '  \n'}, {'text': 'x' * 2001}])
def test_bad_text_never_reaches_the_model(body):
    response, provider = estimate(body=body)
    assert response.status_code == 422
    provider.complete.assert_not_awaited()


@pytest.mark.parametrize('failure,status,code', [
    (ProviderError('provider_unavailable', 'AI is temporarily unavailable.', 503), 503, 'provider_unavailable'),
    (Completion('private model output'), 502, 'invalid_provider_response'),
    (Completion(json.dumps({'items': [{**ROTI, 'calories': 3001}]})), 502, 'invalid_provider_response'),
    (Completion(json.dumps({'items': [{**ROTI, 'fat_g': -1}]})), 502, 'invalid_provider_response'),
    (Completion('{"items": []}'), 422, 'no_food_found'),
])
def test_failures_are_clean(failure, status, code):
    response, _ = estimate(failure, failure)
    assert response.status_code == status
    assert response.json()['error']['code'] == code
    assert 'private' not in response.text


def test_estimates_are_limited():
    client = make_client(ai_hourly_limit=1)
    client.app.state.ai.provider = FakeProvider(*[Completion(json.dumps({'items': [ROTI]}))] * 2)
    codes = [client.post('/api/v1/food/estimate', json={'text': 'roti'}).status_code for _ in range(2)]
    assert codes == [200, 429]


@pytest.mark.parametrize('params', [
    {}, {'from': '2026-01-02', 'to': '2026-01-01'}, {'from': '2025-01-01', 'to': '2026-01-01'},
    {'from': 'today', 'to': 'today'},
])
def test_summary_validation(params):
    assert for_user(MagicMock(), USER).get('/api/v1/food/summary', params=params).status_code == 422


def test_food_needs_a_token():
    client = make_client(signed_in=False)
    assert client.get('/api/v1/food/summary', params=RANGE).status_code == 401
    assert client.post('/api/v1/food/estimate', json={'text': 'x'}).status_code == 401


def test_a_missing_migration_is_named():
    error = ProgrammingError('SELECT private', {}, MagicMock(sqlstate='42P01'))
    response = for_user(MagicMock(user_session=MagicMock(side_effect=error)), USER).get('/api/v1/food/summary', params=RANGE)
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'database_outdated'
    assert 'private' not in response.text


# Database tests ---------------------------------------------------------------------

def eat(session, user, day, calories, fiber=0.0):
    session.execute(text("INSERT INTO food_entries (user_id, eaten_on, name, calories, protein_g, carbs_g, fat_g, fiber_g) "
                         "VALUES (:u, :d, 'Food', :c, 10.1, 20.2, 5.3, :f)"), {'u': user.id, 'd': day, 'c': calories, 'f': fiber})


def plan(session, user, calories, activated_at):
    session.execute(text("UPDATE nutrition_plans SET is_active = false WHERE user_id = :u"), {'u': user.id})
    plan_id: UUID = session.execute(text(
        "INSERT INTO nutrition_plans (user_id, goal, bmr, tdee, calories, protein_g, carbs_g, fat_g, fiber_g, source, is_active) "
        "VALUES (:u, 'maintain', 1600, 2400, :c, 150, 270, 80, 34, 'baseline', true) RETURNING id"),
        {'u': user.id, 'c': calories}).scalar_one()
    session.execute(text('UPDATE nutrition_plan_activations SET activated_at = :t WHERE plan_id = :p'),
                    {'t': activated_at, 'p': plan_id})


def test_summary_totals_targets_and_adherence(test_database, two_users):
    a, b = two_users
    with test_database.service_session() as s:
        # 20:00 UTC is already the next day in Karachi.
        plan(s, a, 2000, '2026-01-01T20:00:00Z')
        plan(s, a, 3000, '2026-01-05T08:00:00Z')
        for day, calories in [('2026-01-01', 900), ('2026-01-02', 1200.5), ('2026-01-02', 750.3), ('2026-01-03', 1000),
                              ('2026-01-05', 2900)]:
            eat(s, a, day, calories, fiber=1.5)
        eat(s, b, '2026-01-02', 5000)

    def summary(user, **params):
        response = for_user(test_database, user).get('/api/v1/food/summary', params={**RANGE, **params})
        assert response.status_code == 200, response.text
        return response.json()

    mine = summary(a, tz='Asia/Karachi')
    days = {d['date'][-2:]: d for d in mine['days']}
    assert len(days) == 7
    second = days['02']  # the sum of its two entries
    assert (second['entries'], second['calories'], second['protein_g'], second['carbs_g'], second['fat_g'],
            second['fiber_g']) == (2, 1950.8, 20.2, 40.4, 10.6, 3.0)
    assert [(d['target'] or {}).get('calories') for d in mine['days']] == [None, 2000, 2000, 2000, 3000, 3000, 3000]
    assert [d['status'] for d in mine['days']] == [
        'no_target', 'on_target', 'under', 'not_logged', 'on_target', 'not_logged', 'not_logged']
    assert (mine['logged_days'], mine['on_target_days'], mine['adherence_percent']) == (4, 2, 67)

    assert summary(a)['days'][0]['target']['calories'] == 2000  # in UTC the plan started a day earlier
    theirs = summary(b)
    assert (theirs['logged_days'], theirs['adherence_percent'], theirs['days'][1]['target']) == (1, None, None)
    bad = for_user(test_database, a).get('/api/v1/food/summary', params={**RANGE, 'tz': 'Mars/Base'})
    assert bad.status_code == 422


def test_users_cannot_write_plans_or_the_activation_log(test_database, two_users):
    for statement in ("INSERT INTO nutrition_plan_activations (user_id, plan_id) VALUES (:u, :u)",
                      "UPDATE nutrition_plans SET calories = 1 WHERE user_id = :u"):
        with pytest.raises(ProgrammingError):
            with test_database.user_session(two_users[0]) as s:
                s.execute(text(statement), {'u': two_users[0].id})
