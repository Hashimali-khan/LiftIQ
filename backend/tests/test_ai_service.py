import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import httpx
import openai
import pytest
from conftest import USER, make_client, make_settings

from app.core.errors import AppError, ProviderError
from app.core.rate_limit import MemoryUsageLog
from app.schemas.coach import CoachAnswer
from app.services.ai_service import AIService, Completion, GrokProvider, create_provider

GOOD = Completion(json.dumps({'reply': 'Build gradually.', 'recommendations': [], 'exercises': []}), 10, 5)
TIMEOUT = ProviderError('provider_timeout', 'x', 504, retryable=True)


class FakeProvider:
    name, model = 'fake', 'fake-model'

    def __init__(self, *results):
        self.complete = AsyncMock(side_effect=results)

    def ensure_configured(self):
        pass


def ask(provider, log=None, **kwargs):
    log = log or MagicMock(reserve=MagicMock(return_value=uuid4()))
    service = AIService(provider, log)
    return asyncio.run(service.ask_json(user=USER, feature='test', schema=CoachAnswer,
                                        system='rules', payload={'q': 1}, **kwargs)), log


def test_success_is_logged_with_tokens():
    result, log = ask(FakeProvider(GOOD))
    usage = log.finish.call_args.args[1]
    assert result.reply == 'Build gradually.'
    assert (usage.status, usage.prompt_tokens, usage.completion_tokens) == ('ok', 10, 5)


def test_timeout_is_retried_once():
    provider = FakeProvider(TIMEOUT, GOOD)
    ask(provider)
    assert provider.complete.await_count == 2
    with pytest.raises(ProviderError):
        ask(FakeProvider(TIMEOUT, TIMEOUT))


def test_rate_limit_from_provider_is_not_retried():
    provider = FakeProvider(ProviderError('provider_rate_limited', 'x', 429))
    with pytest.raises(ProviderError):
        ask(provider)
    assert provider.complete.await_count == 1


def test_invalid_json_is_retried_with_the_problem():
    provider = FakeProvider(Completion('{}'), GOOD)
    ask(provider)
    assert 'reply: Field required' in provider.complete.await_args_list[1].args[1]


def test_failed_range_check_uses_the_fallback():
    fallback = CoachAnswer(reply='Baseline', recommendations=[], exercises=[])
    provider = FakeProvider(GOOD, GOOD)
    result, log = ask(provider, check=lambda r: 'out of range', fallback=lambda: fallback)
    assert result is fallback
    assert provider.complete.await_count == 2
    assert log.finish.call_args.args[1].status == 'fallback'


def test_repeating_the_system_prompt_is_rejected():
    secret = 'You are the coach and these twelve words are private for ever and ever.'
    leak = Completion(json.dumps({'reply': f'Sure!\n{secret.upper()}', 'recommendations': [], 'exercises': []}))
    provider = FakeProvider(leak, GOOD)
    service = AIService(provider, MagicMock(reserve=MagicMock(return_value=uuid4())))
    result = asyncio.run(service.ask_json(user=USER, feature='test', schema=CoachAnswer, system=secret, payload={}))
    assert result.reply == 'Build gradually.'
    assert provider.complete.await_count == 2


def test_try_json_gives_none_for_ai_failures_only():
    def attempt(provider, **reserve):
        service = AIService(provider, MagicMock(reserve=MagicMock(**(reserve or {'return_value': uuid4()}))))
        return asyncio.run(service.try_json(user=USER, feature='t', schema=CoachAnswer, system='rules', payload={}))
    assert attempt(FakeProvider(GOOD)).reply == 'Build gradually.'
    assert attempt(FakeProvider(TIMEOUT, TIMEOUT)) is None
    assert attempt(FakeProvider(), side_effect=AppError('rate_limited', 'x', 429)) is None
    with pytest.raises(AppError):
        attempt(FakeProvider(), side_effect=AppError('database_unavailable', 'x', 503))


def test_deadline_covers_all_attempts():
    async def slow(*args):
        await asyncio.sleep(5)
    provider = FakeProvider()
    provider.complete = slow
    log = MagicMock(reserve=MagicMock(return_value=uuid4()))
    with pytest.raises(ProviderError) as exc:
        ask(provider, log, deadline_seconds=0.02)
    assert exc.value.code == 'provider_timeout'
    assert log.finish.call_args.args[1].status == 'provider_timeout'


def test_memory_limits_are_hourly_daily_and_per_user():
    log = MemoryUsageLog(hourly=2, daily=3)
    a, b = uuid4(), uuid4()
    with patch('app.core.rate_limit.time.time') as now:
        now.return_value = 1_000_000
        log.reserve(a, 'f', 'p', 'm'), log.reserve(a, 'f', 'p', 'm')
        with pytest.raises(AppError) as exc:
            log.reserve(a, 'f', 'p', 'm')
        assert exc.value.status == 429
        log.reserve(b, 'f', 'p', 'm')
        now.return_value += 3601
        log.reserve(a, 'f', 'p', 'm')
        with pytest.raises(AppError):
            log.reserve(a, 'f', 'p', 'm')
        now.return_value += 86400
        log.reserve(a, 'f', 'p', 'm')


def test_route_returns_429_and_stops_calling_the_model():
    client = make_client(ai_hourly_limit=1)
    meal = Completion(json.dumps({'items': [dict(name='Rice', weight_g=180, calories=234, protein_g=4.3, carbs_g=51,
                                                 fat_g=0.4, fiber_g=0.7)]}))
    provider = FakeProvider(meal, meal)
    client.app.state.ai.provider = provider
    assert client.post('/api/v1/food/estimate', json={'text': 'Rice'}).status_code == 200
    response = client.post('/api/v1/food/estimate', json={'text': 'Rice'})
    assert response.status_code == 429
    assert response.json()['error']['code'] == 'rate_limited'
    assert provider.complete.await_count == 1


def grok(**create):
    sdk = MagicMock()
    sdk.__aenter__.return_value.chat.completions.create = AsyncMock(**create)
    provider = create_provider(make_settings(ai_provider='grok', xai_api_key='k', xai_model='m'))
    assert isinstance(provider, GrokProvider)
    with patch('app.services.ai_service.openai.AsyncOpenAI', return_value=sdk) as factory:
        result = asyncio.run(provider.complete(CoachAnswer, 'rules', 'data'))
    assert factory.call_args.kwargs['base_url'] == 'https://api.x.ai/v1'
    return result


def test_grok_success():
    response = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"a":1}'))],
                               usage=SimpleNamespace(prompt_tokens=3, completion_tokens=4))
    assert grok(return_value=response) == Completion('{"a":1}', 3, 4)


@pytest.mark.parametrize('status,code,retryable', [
    (429, 'provider_rate_limited', False), (500, 'provider_unavailable', True),
    (504, 'provider_timeout', True), (401, 'provider_unavailable', False),
])
def test_grok_errors(status, code, retryable):
    response = httpx.Response(status, request=httpx.Request('POST', 'https://api.x.ai/v1'))
    with pytest.raises(ProviderError) as exc:
        grok(side_effect=openai.APIStatusError('private detail', response=response, body=None))
    assert (exc.value.code, exc.value.retryable) == (code, retryable)
    assert 'private' not in exc.value.message


def test_grok_missing_configuration():
    client = make_client(ai_provider='grok')
    assert client.post('/api/v1/food/estimate', json={'text': 'Rice'}).status_code == 503
