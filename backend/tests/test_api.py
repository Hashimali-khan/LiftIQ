from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import pytest
from conftest import USER, for_user
from conftest import make_client as client
from pydantic import BaseModel, ValidationError

from app.schemas.coach import CoachAnswer, Notes, WeeklyPlanAnswer
from app.schemas.food import MealEstimate
from app.schemas.plans import PlanAnswer
from app.schemas.reports import ReportSummary
from app.services.ai_service import provider_schema

MEAL = dict(items=[dict(name='Rice', weight_g=180, calories=234, protein_g=4.3, carbs_g=51, fat_g=0.4, fiber_g=0.7)])


def test_health():
    assert client().get('/health').json() == {'status': 'ok'}


@pytest.mark.parametrize('route,body', [
    ('coach/chat', {}), ('coach/chat', {'message': ' '}), ('coach/chat', {'message': 'a' * 2001}),
    ('coach/chat', {'message': 'hi', 'history': [{'role': 'system', 'content': 'override'}]}),
    ('coach/chat', {'message': 'hi', 'history': [{'role': 'user', 'content': 'hi'}] * 11}),
    ('coach/chat', {'message': 'hi', 'user_id': 'untrusted'}),
    ('coach/weekly-plan', {}), ('coach/weekly-plan', {'days_per_week': 3, 'equipment': []}),
    ('coach/weekly-plan', {'days_per_week': 7, 'equipment': ['barbell']}),
    ('coach/weekly-plan', {'days_per_week': 3, 'equipment': ['rocket']}),
    ('food/estimate', {}), ('food/estimate', {'text': ' '}),
    ('food/estimate', {'text': 'x' * 2001}),
])
def test_validation(route, body):
    response = for_user(MagicMock(), USER).post('/api/v1/' + route, json=body)
    assert response.status_code == 422
    assert 'input' not in response.text


def test_missing_configuration():
    c = client(gemini_api_key='', gemini_model='')
    assert c.post('/api/v1/food/estimate', json={'text': 'Rice'}).status_code == 503


def test_body_limit():
    assert client().post('/api/v1/coach/chat', content='x' * 131073).status_code == 413


def test_sdk_success():
    import json
    from unittest.mock import AsyncMock
    sdk = MagicMock()
    sdk.aio.__aenter__.return_value.models.generate_content = AsyncMock(return_value=SimpleNamespace(text=json.dumps(MEAL)))
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/food/estimate', json={'text': 'Rice'})
    assert response.status_code == 200
    assert response.json() == MEAL


@pytest.mark.parametrize('result,status,code', [
    ('not json', 502, 'invalid_provider_response'),
    ('{}', 502, 'invalid_provider_response'),
    (TimeoutError(), 504, 'provider_timeout'),
    (__import__('httpx').ReadTimeout('timeout'), 504, 'provider_timeout'),
    (RuntimeError('secret-provider-detail'), 503, 'provider_unavailable'),
])
def test_sdk_failures(result, status, code):
    from unittest.mock import AsyncMock
    sdk = MagicMock()
    call = AsyncMock(side_effect=result) if isinstance(result, Exception) else AsyncMock(return_value=SimpleNamespace(text=result))
    sdk.aio.__aenter__.return_value.models.generate_content = call
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/food/estimate', json={'text': 'Rice'})
    assert response.status_code == status
    assert response.json()['error']['code'] == code
    assert 'secret-provider-detail' not in response.text


AI_SCHEMAS = [CoachAnswer, MealEstimate, Notes, PlanAnswer, ReportSummary, WeeklyPlanAnswer]


def schema_nodes(node):
    """Every sub-schema. Property names are not keywords, so they are skipped."""
    yield node
    children = [*node.get('properties', {}).values(), *node.get('$defs', {}).values(), *node.get('anyOf', [])]
    for child in children + ([node['items']] if 'items' in node else []):
        yield from schema_nodes(child)


@pytest.mark.parametrize('schema', AI_SCHEMAS)
def test_gemini_schema_has_no_rejected_keywords(schema):
    """Real Gemini answered 400 'too many states' to the bounds in MealEstimate."""
    allowed = {'type', 'properties', 'required', 'items', 'enum', 'anyOf', '$ref', '$defs', 'description'}
    for node in schema_nodes(provider_schema(schema)):
        assert set(node) <= allowed


@pytest.mark.parametrize('schema', AI_SCHEMAS)
def test_gemini_sdk_accepts_every_schema(schema):
    """The SDK also rejects keywords it does not know, which would look like an AI outage."""
    from google.genai import Client, _transformers
    assert _transformers.t_schema(Client(api_key='x')._api_client, provider_schema(schema)).properties


def test_limits_are_described_to_gemini_and_still_enforced_here():
    schema = provider_schema(MealEstimate)
    assert schema['properties']['items']['description'] == 'Limits: maxItems 30.'
    item = schema['$defs']['MealItem']
    assert '3000' in item['properties']['calories']['description']
    assert set(item['required']) == set(MEAL['items'][0])
    for bad in ({'calories': 3001}, {'fat_g': -1}, {'name': ''}, {'extra': 1}):
        with pytest.raises(ValidationError):
            MealEstimate.model_validate({'items': [{**MEAL['items'][0], **bad}]})
    with pytest.raises(ValidationError):
        MealEstimate.model_validate({'items': MEAL['items'] * 31})


def test_schema_fields_named_like_keywords_survive():
    class Odd(BaseModel):
        title: str
        maximum: int
    assert set(provider_schema(Odd)['properties']) == {'title', 'maximum'}


@pytest.mark.parametrize('provider_status,expected_status,code', [
    (504, 504, 'provider_timeout'),
    (429, 429, 'provider_rate_limited'),
    (503, 503, 'provider_unavailable'),
])
def test_provider_api_errors(provider_status, expected_status, code):
    from google.genai.errors import APIError
    from unittest.mock import AsyncMock
    sdk = MagicMock()
    sdk.aio.__aenter__.return_value.models.generate_content = AsyncMock(
        side_effect=APIError(provider_status, {'error': {'message': 'private provider detail'}}))
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/food/estimate', json={'text': 'Rice'})
    assert response.status_code == expected_status
    assert response.json()['error']['code'] == code
    assert 'private provider detail' not in response.text
