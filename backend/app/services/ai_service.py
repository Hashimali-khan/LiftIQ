"""The only module that talks to an AI model.

ask_json(): reserve quota -> call the provider (one retry on timeout/5xx) -> validate
with Pydantic plus an optional range check and a prompt-leak check (one retry with the error attached) ->
fallback or a clean error -> write the usage log.
"""
import asyncio
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol, TypeVar

import httpx
import openai
from fastapi.concurrency import run_in_threadpool
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.core.auth import CurrentUser
from app.core.config import Settings
from app.core.errors import AppError, ProviderError
from app.core.rate_limit import Usage, UsageLog
from app.services.fact_check import repeats_prompt, texts_in
from app.services.mock_provider import MockProvider

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)
MAX_OUTPUT_TOKENS = 4096
TEMPERATURE = 0.2
# Covers all retries of one request. Stays below AI_TIMEOUT_MS in src/lib/api.ts.
DEADLINE_SECONDS = 90


def not_configured(names: str) -> ProviderError:
    return ProviderError("provider_not_configured", f"Configure {names} on the backend.", 503)


def timed_out() -> ProviderError:
    return ProviderError("provider_timeout", "AI request timed out. Please retry.", 504, retryable=True)


def rate_limited() -> ProviderError:
    return ProviderError("provider_rate_limited", "AI request limit reached. Please try again shortly.", 429)


def unavailable(retryable: bool = False) -> ProviderError:
    return ProviderError("provider_unavailable", "AI is temporarily unavailable. Please retry.", 503, retryable)


# Gemini compiles the schema into a decoding constraint. It answers 400 to keywords it does not
# know, and also to ones it knows when they add up to "too many states", as number bounds inside
# a long list do. So it gets the structure only.
STRUCTURE = {"type", "properties", "required", "items", "enum", "anyOf", "$ref", "$defs", "description"}
LIMITS = ("minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength", "minItems", "maxItems")


def provider_schema(schema: type[BaseModel]) -> dict:
    """The schema for Gemini. Limits become text for the model; Pydantic still enforces them on the answer."""
    def clean(node: dict) -> dict:
        result = {key: value for key, value in node.items() if key in STRUCTURE}
        limits = ", ".join(f"{key} {node[key]}" for key in LIMITS if key in node)
        if limits:
            result["description"] = " ".join(filter(None, (node.get("description"), f"Limits: {limits}.")))
        for key in ("properties", "$defs"):  # keys here are names, not keywords
            if key in node:
                result[key] = {name: clean(value) for name, value in node[key].items()}
        if "items" in node:
            result["items"] = clean(node["items"])
        if "anyOf" in node:
            result["anyOf"] = [clean(option) for option in node["anyOf"]]
        return result
    return clean(schema.model_json_schema())


@dataclass
class Completion:
    text: str
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class Provider(Protocol):
    name: str
    model: str

    def ensure_configured(self) -> None: ...
    async def complete(self, schema: type[BaseModel], system: str, user: str) -> Completion: ...


class GeminiProvider:
    name = "gemini"

    def __init__(self, settings: Settings):
        self.key = settings.gemini_api_key.get_secret_value()
        self.model = settings.gemini_model.strip()
        self.timeout = settings.ai_timeout_seconds

    def ensure_configured(self):
        if not self.key or not self.model:
            raise not_configured("GEMINI_API_KEY and GEMINI_MODEL")

    async def complete(self, schema, system, user):
        try:
            async with genai.Client(
                api_key=self.key,
                http_options=types.HttpOptions(timeout=int(self.timeout * 1000)),
            ).aio as client:
                async with asyncio.timeout(self.timeout):
                    response = await client.models.generate_content(
                        model=self.model,
                        contents=user,
                        config=types.GenerateContentConfig(
                            system_instruction=system,
                            response_mime_type="application/json",
                            response_schema=provider_schema(schema),
                            max_output_tokens=MAX_OUTPUT_TOKENS,
                            temperature=TEMPERATURE,
                        ),
                    )
            usage = getattr(response, "usage_metadata", None)
            return Completion(response.text or "", getattr(usage, "prompt_token_count", None),
                              getattr(usage, "candidates_token_count", None))
        except (TimeoutError, httpx.TimeoutException):
            raise timed_out() from None
        except errors.APIError as exc:
            logger.warning("Gemini API failure status=%s", exc.code)
            if exc.code == 504:
                raise timed_out() from None
            if exc.code == 429:
                raise rate_limited() from None
            raise unavailable(retryable=(exc.code or 0) >= 500) from None
        except Exception as exc:
            logger.warning("Gemini failure type=%s", type(exc).__name__)
            raise unavailable() from None


class GrokProvider:
    """xAI through its OpenAI-compatible API."""
    name = "grok"

    def __init__(self, settings: Settings):
        self.key = settings.xai_api_key.get_secret_value()
        self.model = settings.xai_model.strip()
        self.timeout = settings.ai_timeout_seconds

    def ensure_configured(self):
        if not self.key or not self.model:
            raise not_configured("XAI_API_KEY and XAI_MODEL")

    async def complete(self, schema, system, user):
        instructions = f"{system}\n\nJSON schema:\n{json.dumps(schema.model_json_schema())}"
        try:
            async with openai.AsyncOpenAI(
                api_key=self.key, base_url="https://api.x.ai/v1", timeout=self.timeout, max_retries=0,
            ) as client:
                async with asyncio.timeout(self.timeout):
                    response = await client.chat.completions.create(
                        model=self.model,
                        messages=[{"role": "system", "content": instructions}, {"role": "user", "content": user}],
                        response_format={"type": "json_object"},
                        max_tokens=MAX_OUTPUT_TOKENS,
                        temperature=TEMPERATURE,
                    )
            usage = response.usage
            return Completion(response.choices[0].message.content or "",
                              getattr(usage, "prompt_tokens", None), getattr(usage, "completion_tokens", None))
        except (TimeoutError, openai.APITimeoutError):
            raise timed_out() from None
        except openai.APIStatusError as exc:
            logger.warning("Grok API failure status=%s", exc.status_code)
            if exc.status_code == 504:
                raise timed_out() from None
            if exc.status_code == 429:
                raise rate_limited() from None
            raise unavailable(retryable=exc.status_code >= 500) from None
        except Exception as exc:
            logger.warning("Grok failure type=%s", type(exc).__name__)
            raise unavailable() from None


def create_provider(settings: Settings) -> Provider:
    if settings.ai_provider == "mock":
        return MockProvider()
    return GrokProvider(settings) if settings.ai_provider == "grok" else GeminiProvider(settings)


class AIService:
    def __init__(self, provider: Provider, usage_log: UsageLog):
        self.provider, self.usage_log = provider, usage_log

    async def ask_json(
        self, *, user: CurrentUser, feature: str, schema: type[T], system: str, payload: dict,
        check: Callable[[T], str | None] | None = None, fallback: Callable[[], T] | None = None,
        deadline_seconds: float = DEADLINE_SECONDS,
    ) -> T:
        """`check` returns a problem description, or None when the values are acceptable.
        `fallback` supplies a computed result when the AI fails. Without it, the error is raised."""
        try:
            self.provider.ensure_configured()
        except ProviderError:
            if fallback:
                return fallback()
            raise

        log_id = await run_in_threadpool(
            self.usage_log.reserve, user.id, feature, self.provider.name, self.provider.model)
        started, status, used = time.monotonic(), "error", []
        try:
            try:
                async with asyncio.timeout(deadline_seconds):
                    result = await self._ask(schema, system, payload, check, used)
            except TimeoutError:
                raise timed_out() from None
            status = "ok"
            return result
        except ProviderError as exc:
            status = exc.code
            if fallback:
                status = "fallback"
                return fallback()
            raise
        finally:
            await run_in_threadpool(self.usage_log.finish, log_id, Usage(
                status=status, latency_ms=int((time.monotonic() - started) * 1000),
                prompt_tokens=sum(c.prompt_tokens or 0 for c in used) or None,
                completion_tokens=sum(c.completion_tokens or 0 for c in used) or None))

    async def try_json(self, **request) -> BaseModel | None:
        """ask_json() for features that work without AI: None if there is no acceptable answer,
        also when the user has used up the AI limit."""
        try:
            return await self.ask_json(**request)
        except ProviderError:
            return None
        except AppError as exc:
            if exc.code == "rate_limited":
                return None
            raise

    async def _ask(self, schema, system, payload, check, used: list[Completion]):
        user_message, problem = json.dumps(payload), None
        for _ in range(2):
            instructions = system if problem is None else (
                f"{system}\n\nYour previous answer was rejected: {problem}\nReturn corrected JSON.")
            completion = await self._call(schema, instructions, user_message)
            used.append(completion)
            try:
                result = schema.model_validate_json(completion.text)
            except ValidationError as exc:
                # Locations and messages only. Never echo the model's raw output.
                problem = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()[:5])
                continue
            problem = check(result) if check else None
            if repeats_prompt(" ".join(texts_in(result.model_dump())), system):
                problem = "It repeats your instructions, which are private."
            if problem is None:
                return result
        raise ProviderError("invalid_provider_response", "AI returned an invalid response. Please retry.", 502)

    async def _call(self, schema, system, user_message) -> Completion:
        try:
            return await self.provider.complete(schema, system, user_message)
        except ProviderError as exc:
            if not exc.retryable:
                raise
        return await self.provider.complete(schema, system, user_message)
