import json
from datetime import date
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from conftest import USER, for_user, make_client
from sqlalchemy import text
from test_ai_service import FakeProvider

from app.core.errors import AppError, ProviderError
from app.services import plan_service
from app.services.ai_service import Completion
from app.services.nutrition_calc import Person
from app.services.plan_service import Inputs

# Baseline for fat loss at 0.5 kg per week: 2209 kcal, 160 g protein, 248 g carbs, 64 g fat.
INPUTS = Inputs(Person('male', 30, 180, 80, 'moderate'), date(2026, 12, 18), 75, 'kg')
BODY = {'goal': 'fat_loss', 'pace_kg_per_week': 0.5}


def answer(**changes):
    plan = dict(calories=2150, protein_g=165, carbs_g=229, fat_g=64, fiber_g=32, explanation='Because.', tips=['Eat daal.'])
    return Completion(json.dumps({**plan, **changes}))


TOO_LOW = answer(calories=800, protein_g=60, carbs_g=80, fat_g=26)


def generate(provider=None, inputs=INPUTS, body=BODY, reserve=None, **settings):
    """Calls the route with a mocked model and database. Returns what it would save."""
    client = for_user(MagicMock(), USER, **settings)
    ai = client.app.state.ai
    ai.usage_log = MagicMock(reserve=reserve or MagicMock(return_value=uuid4()))
    if provider:
        ai.provider = provider

    def save(database, user_id, values):
        assert user_id == USER.id
        return plan_service.Plan(**{**values, 'tips': json.loads(values['tips'])} | {
            'inputs_snapshot': json.loads(values['inputs_snapshot']),
            'id': uuid4(), 'is_active': True, 'created_at': '2026-12-18T00:00:00Z'})

    with patch.object(plan_service, 'load_inputs', return_value=inputs), \
            patch.object(plan_service, 'save_active', save):
        response = client.post('/api/v1/plans/generate', json=body)
    assert response.status_code == 200, response.text
    return response.json()


def assert_baseline(plan):
    assert plan['source'] == 'baseline'
    assert (plan['calories'], plan['protein_g'], plan['carbs_g'], plan['fat_g']) == (2209, 160, 248, 64)
    assert '2759 kcal' in plan['explanation'] and '0.5 kg per week' in plan['explanation']
    assert plan['tips']


def test_a_good_ai_answer_is_saved():
    plan = generate(FakeProvider(answer()))
    assert (plan['source'], plan['calories'], plan['explanation']) == ('ai', 2150, 'Because.')
    assert (plan['bmr'], plan['tdee']) == (1780, 2759)  # always computed, never taken from the AI
    assert plan['inputs_snapshot']['weight_kg'] == 80
    assert plan['inputs_snapshot']['baseline']['calories'] == 2209


def test_an_800_kcal_answer_is_rejected():
    provider = FakeProvider(TOO_LOW, TOO_LOW)
    assert_baseline(generate(provider))
    assert 'at least 1500' in provider.complete.await_args_list[1].args[1]  # the model was told why


def test_a_corrected_answer_is_accepted():
    assert generate(FakeProvider(TOO_LOW, answer()))['source'] == 'ai'


@pytest.mark.parametrize('failure', [
    ProviderError('provider_unavailable', 'x', 503), ProviderError('provider_rate_limited', 'x', 429),
    Completion('not json'),
])
def test_ai_failure_saves_the_baseline(failure):
    assert_baseline(generate(FakeProvider(failure, failure)))


def test_without_an_ai_key():
    assert_baseline(generate(gemini_api_key='', gemini_model=''))


def test_an_exhausted_ai_limit_still_gives_a_plan():
    reserve = MagicMock(side_effect=AppError('rate_limited', 'x', 429))
    provider = FakeProvider()
    assert_baseline(generate(provider, reserve=reserve))
    provider.complete.assert_not_awaited()


def test_the_model_gets_no_identity():
    provider = FakeProvider(answer())
    generate(provider)
    prompt = ' '.join(map(str, provider.complete.await_args.args[1:]))
    assert USER.email not in prompt and str(USER.id) not in prompt


def test_cautions_do_not_depend_on_the_ai():
    teen = Inputs(Person('female', 15, 170, 48, 'light'), date(2026, 12, 18), None, 'lb')
    for provider in (FakeProvider(ProviderError('x', 'x', 503)), FakeProvider(answer(
            calories=1390, protein_g=96, carbs_g=165, fat_g=38, fiber_g=19))):
        plan = generate(provider, inputs=teen, body={'goal': 'fat_loss', 'pace_kg_per_week': 0.25})
        assert 'under 18' in plan['tips'][0] and 'already low' in plan['tips'][1]


def test_explanation_uses_the_users_unit_and_admits_the_floor():
    small = Inputs(Person('female', 60, 150, 50, 'sedentary'), date(2026, 12, 18), None, 'lb')
    off = dict(gemini_api_key='')
    assert 'lowest target' in generate(inputs=small, **off)['explanation']
    assert '1.1 lb per week' in generate(inputs=Inputs(INPUTS.person, INPUTS.weight_measured_on, 75, 'lb'), **off)['explanation']


@pytest.mark.parametrize('body', [
    {}, {'goal': 'bulk'}, {'goal': 'fat_loss'}, {'goal': 'fat_loss', 'pace_kg_per_week': 1.2},
    {'goal': 'muscle_gain', 'pace_kg_per_week': 0.6}, {'goal': 'maintain', 'pace_kg_per_week': 0.5},
    {**BODY, 'user_id': 'x'},
])
def test_validation(body):
    client = for_user(MagicMock(), USER)
    assert client.post('/api/v1/plans/generate', json=body).status_code == 422
    assert client.get('/api/v1/plans/preview', params=body).status_code == 422


@pytest.mark.parametrize('method,path', [
    ('POST', '/generate'), ('GET', ''), ('GET', '/active'), ('GET', '/preview'), ('POST', f'/{uuid4()}/activate'),
])
def test_needs_a_token(method, path):
    assert make_client(signed_in=False).request(method, '/api/v1/plans' + path).status_code == 401


# Database tests ---------------------------------------------------------------------

@pytest.fixture
def clients(test_database, two_users):
    """Two signed-in users without an AI key. Only the first one has a complete profile."""
    with test_database.service_session() as s:
        s.execute(text("UPDATE profiles SET sex = 'male', date_of_birth = '1990-01-01', height_cm = 180, "
                       "activity_level = 'moderate' WHERE user_id = :u"), {'u': two_users[0].id})
        s.execute(text("INSERT INTO weight_entries (user_id, measured_on, weight_kg) "
                       "VALUES (:u, '2026-01-01', 90), (:u, '2026-01-09', 80)"), {'u': two_users[0].id})
    return [for_user(test_database, u, gemini_api_key='') for u in two_users]


def make_plan(client, goal='fat_loss', pace=0.5):
    response = client.post('/api/v1/plans/generate', json={'goal': goal, 'pace_kg_per_week': pace})
    assert response.status_code == 200, response.text
    return response.json()


def test_generate_list_and_activate(test_database, two_users, clients):
    ana = clients[0]
    assert ana.get('/api/v1/plans/active').json() is None
    preview = ana.get('/api/v1/plans/preview', params=BODY).json()
    assert ana.get('/api/v1/plans').json() == []  # a preview saves nothing

    first = make_plan(ana)
    assert first['calories'] == preview['calories']
    assert first['inputs_snapshot']['weight_kg'] == 80  # the latest weigh-in
    second = make_plan(ana, 'maintain', 0)
    assert ana.get('/api/v1/plans/active').json()['id'] == second['id']
    assert [(p['id'], p['is_active']) for p in ana.get('/api/v1/plans').json()] == [
        (second['id'], True), (first['id'], False)]

    for _ in range(2):  # activating twice changes nothing
        assert ana.post(f"/api/v1/plans/{first['id']}/activate").json()['is_active']
    assert ana.get('/api/v1/plans/active').json()['id'] == first['id']
    with test_database.service_session() as s:
        goal = s.execute(text('SELECT goal, pace_kg_per_week FROM profiles WHERE user_id = :u'), {'u': two_users[0].id}).one()
        log = s.execute(text('SELECT plan_id FROM nutrition_plan_activations WHERE user_id = :u ORDER BY id'),
                        {'u': two_users[0].id}).scalars().all()
    assert (goal[0], float(goal[1])) == ('fat_loss', 0.5)
    assert list(map(str, log)) == [first['id'], second['id'], first['id']]


def test_other_users_plans_are_invisible(clients):
    ana, ben = clients
    plan = make_plan(ana)
    assert ben.post(f"/api/v1/plans/{plan['id']}/activate").status_code == 404
    assert ben.get('/api/v1/plans').json() == []
    assert ben.get('/api/v1/plans/active').json() is None
    assert ana.get('/api/v1/plans/active').json()['id'] == plan['id']


def test_an_incomplete_profile_is_explained(clients):
    response = clients[1].post('/api/v1/plans/generate', json=BODY)
    assert response.status_code == 422
    assert response.json()['error']['code'] == 'profile_incomplete'


def test_a_failed_save_keeps_the_old_plan(test_database, two_users, clients):
    plan = make_plan(clients[0])
    with pytest.raises(Exception):
        plan_service.save_active(test_database, two_users[0].id, {'goal': 'nonsense'})
    values = {**BODY, **{k: plan[k] for k in ('bmr', 'tdee', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'explanation')},
              'fiber_g': -1, 'tips': '[]', 'source': 'ai', 'inputs_snapshot': '{}'}
    with pytest.raises(Exception, match='fiber_g'):
        plan_service.save_active(test_database, two_users[0].id, values)
    assert clients[0].get('/api/v1/plans/active').json()['id'] == plan['id']
