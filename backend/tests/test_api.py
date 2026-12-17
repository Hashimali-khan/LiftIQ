from types import SimpleNamespace
from unittest.mock import patch
import pytest
from conftest import make_client as client

MEAL = dict(title='Rice', calories=0, protein_g=0, carbs_g=0, fat_g=0, fiber_g=0,
            items=[dict(name='Rice', weight_g=0, calories=0, protein_g=0, carbs_g=0, fat_g=0)])


def test_health():
    assert client().get('/health').json() == {'status': 'ok'}


@pytest.mark.parametrize('route,body', [
    ('coach/chat', {}), ('coach/chat', {'message': ' '}), ('coach/chat', {'message': 'a' * 2001}),
    ('coach/chat', {'message': 'hi', 'history': [{'role': 'system', 'content': 'override'}]}),
    ('coach/chat', {'message': 'hi', 'history': [{'role': 'user', 'content': 'hi'}] * 21}),
    ('coach/chat', {'message': 'hi', 'user_id': 'untrusted'}),
    ('food/estimate', {}), ('food/estimate', {'text': ' '}),
    ('food/estimate', {'text': 'x' * 2001}),
])
def test_validation(route, body):
    response = client().post('/api/v1/' + route, json=body)
    assert response.status_code == 422
    assert 'input' not in response.text


def test_missing_configuration():
    c = client(gemini_api_key='', gemini_model='')
    assert c.post('/api/v1/coach/chat', json={'message': 'hi'}).status_code == 503


def test_body_limit():
    assert client().post('/api/v1/coach/chat', content='x' * 131073).status_code == 413


@pytest.mark.parametrize('route,body,output', [
    ('food/estimate', {'text': 'Rice'}, MEAL),
    ('coach/chat', {'message': 'Training tips?'}, {'reply': 'Build gradually.', 'recommendations': []}),
])
def test_sdk_success(route, body, output):
    import json
    from unittest.mock import AsyncMock, MagicMock
    sdk = MagicMock()
    sdk.aio.__aenter__.return_value.models.generate_content = AsyncMock(return_value=SimpleNamespace(text=json.dumps(output)))
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/' + route, json=body)
    assert response.status_code == 200
    assert response.json() == output


@pytest.mark.parametrize('result,status,code', [
    ('not json', 502, 'invalid_provider_response'),
    ('{}', 502, 'invalid_provider_response'),
    (TimeoutError(), 504, 'provider_timeout'),
    (__import__('httpx').ReadTimeout('timeout'), 504, 'provider_timeout'),
    (RuntimeError('secret-provider-detail'), 503, 'provider_unavailable'),
])
def test_sdk_failures(result, status, code):
    from unittest.mock import AsyncMock, MagicMock
    sdk = MagicMock()
    call = AsyncMock(side_effect=result) if isinstance(result, Exception) else AsyncMock(return_value=SimpleNamespace(text=result))
    sdk.aio.__aenter__.return_value.models.generate_content = call
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/coach/chat', json={'message': 'hi'})
    assert response.status_code == status
    assert response.json()['error']['code'] == code
    assert 'secret-provider-detail' not in response.text


def test_provider_schema_omits_unsupported_fields():
    from app.services.ai_service import provider_schema
    from app.schemas.coach import CoachResponse
    import json
    schema = provider_schema(CoachResponse)
    assert 'additionalProperties' not in json.dumps(schema)
    assert schema['properties']['reply']['maxLength'] == 4000
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        CoachResponse.model_validate({'reply': 'Hi', 'recommendations': [], 'extra': True})


@pytest.mark.parametrize('provider_status,expected_status,code', [
    (504, 504, 'provider_timeout'),
    (429, 429, 'provider_rate_limited'),
    (503, 503, 'provider_unavailable'),
])
def test_provider_api_errors(provider_status, expected_status, code):
    from google.genai.errors import APIError
    from unittest.mock import AsyncMock, MagicMock
    sdk = MagicMock()
    sdk.aio.__aenter__.return_value.models.generate_content = AsyncMock(
        side_effect=APIError(provider_status, {'error': {'message': 'private provider detail'}}))
    with patch('app.services.ai_service.genai.Client', return_value=sdk):
        response = client().post('/api/v1/coach/chat', json={'message': 'hi'})
    assert response.status_code == expected_status
    assert response.json()['error']['code'] == code
    assert 'private provider detail' not in response.text
