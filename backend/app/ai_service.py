from collections import deque
from dataclasses import dataclass
import logging
import os
import random
import threading
import time
from typing import Protocol, TypeVar

from dotenv import load_dotenv
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel, ValidationError


load_dotenv()

logger = logging.getLogger(__name__)

SchemaT = TypeVar("SchemaT", bound=BaseModel)

DEFAULT_GEMINI_MODEL = "gemini-3.6-flash"


class AIServiceError(Exception):
    """Base error for central AI service failures mapped cleanly to HTTP status."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class AIDisabledError(AIServiceError):
    def __init__(self, message: str = "AI service is currently disabled."):
        super().__init__(message, status_code=503)


class AIConfigurationError(AIServiceError):
    def __init__(self, message: str = "AI provider is not configured."):
        super().__init__(message, status_code=503)


class AIValidationError(AIServiceError):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message, status_code=status_code)


class AIRateLimitError(AIServiceError):
    def __init__(
        self,
        message: str = "AI rate limit reached. Please wait a moment and try again.",
    ):
        super().__init__(message, status_code=429)


class AITimeoutError(AIServiceError):
    def __init__(self, message: str = "AI request timed out. Please try again."):
        super().__init__(message, status_code=504)


class AIProviderError(AIServiceError):
    def __init__(
        self,
        message: str = "AI provider could not complete the request. Please try again.",
        status_code: int = 502,
    ):
        super().__init__(message, status_code=status_code)


@dataclass(frozen=True)
class AISettings:
    ai_enabled: bool
    provider: str
    model: str
    gemini_api_key: str
    timeout_ms: int
    max_retries: int
    max_input_chars: int
    max_output_tokens: int
    user_requests_per_minute: int
    max_concurrent_requests: int


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_int(value: str | None, default: int, minimum: int = 1) -> int:
    try:
        parsed = int(value) if value is not None else default
    except ValueError:
        return default
    return max(minimum, parsed)


def load_ai_settings() -> AISettings:
    """Read AI configuration safely from backend environment variables."""
    return AISettings(
        ai_enabled=_parse_bool(os.getenv("AI_ENABLED"), default=False),
        provider=(os.getenv("AI_PROVIDER") or "gemini").strip().lower(),
        model=(os.getenv("AI_MODEL") or DEFAULT_GEMINI_MODEL).strip(),
        gemini_api_key=(os.getenv("GEMINI_API_KEY") or "").strip(),
        timeout_ms=_parse_int(os.getenv("AI_TIMEOUT_MS"), default=45000, minimum=1000),
        max_retries=_parse_int(os.getenv("AI_MAX_RETRIES"), default=2, minimum=0),
        max_input_chars=_parse_int(
            os.getenv("AI_MAX_INPUT_CHARS"), default=45000, minimum=500
        ),
        max_output_tokens=_parse_int(
            os.getenv("AI_MAX_OUTPUT_TOKENS"), default=4096, minimum=64
        ),
        user_requests_per_minute=_parse_int(
            os.getenv("AI_USER_RPM_LIMIT"), default=10, minimum=1
        ),
        max_concurrent_requests=_parse_int(
            os.getenv("AI_MAX_CONCURRENT_REQUESTS"), default=4, minimum=1
        ),
    )


@dataclass(frozen=True)
class AIGenerationRequest:
    system_instruction: str
    prompt: str
    response_schema: type[BaseModel] | None = None
    temperature: float = 0.2
    max_output_tokens: int | None = None


@dataclass(frozen=True)
class AIGenerationResult:
    provider: str
    model: str
    text: str
    structured_data: BaseModel | None = None


class AIProvider(Protocol):
    name: str

    def generate(
        self,
        request: AIGenerationRequest,
        model: str,
        timeout_ms: int,
        max_output_tokens: int,
    ) -> str:
        """Generate raw text or JSON matching the request."""


def _extract_status_code(exc: Exception) -> int | None:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    return int(code) if isinstance(code, int) else None


def _is_timeout_exception(exc: Exception) -> bool:
    name = type(exc).__name__.lower()
    message = str(exc).lower()
    return (
        isinstance(exc, TimeoutError)
        or "timeout" in name
        or "timed out" in message
        or "deadline" in message
    )


class GeminiAIProvider:
    """Google Gemini API provider using the official google-genai SDK."""

    name = "gemini"

    def __init__(self, api_key: str):
        self._api_key = api_key

    def generate(
        self,
        request: AIGenerationRequest,
        model: str,
        timeout_ms: int,
        max_output_tokens: int,
    ) -> str:
        client = genai.Client(
            api_key=self._api_key,
            http_options=genai_types.HttpOptions(timeout=timeout_ms),
        )

        config_kwargs: dict = {
            "system_instruction": request.system_instruction,
            "temperature": request.temperature,
            "max_output_tokens": max_output_tokens,
        }

        if request.response_schema is not None:
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = request.response_schema

        config = genai_types.GenerateContentConfig(**config_kwargs)

        try:
            response = client.models.generate_content(
                model=model,
                contents=request.prompt,
                config=config,
            )
        except genai_errors.APIError as exc:
            status_code = _extract_status_code(exc)
            if status_code == 429:
                raise AIRateLimitError(
                    "Gemini free-tier rate limit reached. Please try again shortly."
                ) from exc
            if status_code in {401, 403}:
                raise AIConfigurationError(
                    "Gemini API key was rejected or lacks permission."
                ) from exc
            if status_code == 404:
                raise AIConfigurationError(
                    f"Configured Gemini model '{model}' was not found."
                ) from exc
            if _is_timeout_exception(exc) or status_code == 504:
                raise AITimeoutError() from exc
            raise AIProviderError(
                "Gemini API request failed due to an upstream error.",
                status_code=502,
            ) from exc
        except Exception as exc:
            if _is_timeout_exception(exc):
                raise AITimeoutError() from exc
            raise AIProviderError(
                "Unable to communicate with the Gemini API.",
                status_code=502,
            ) from exc

        candidates = getattr(response, "candidates", None) or []
        finish_reason = (
            str(getattr(candidates[0], "finish_reason", ""))
            if candidates
            else ""
        )

        text = getattr(response, "text", None)
        if not isinstance(text, str) or not text.strip():
            if "MAX_TOKENS" in finish_reason:
                raise AIProviderError(
                    "Gemini API response reached the max output tokens limit before completion.",
                    status_code=502,
                )
            raise AIProviderError("Gemini API returned an empty response.")
        if "MAX_TOKENS" in finish_reason and request.response_schema is not None:
            raise AIProviderError(
                "Gemini API structured response reached the output token limit before completion.",
                status_code=502,
            )
        return text.strip()


class PerUserRateLimiter:
    """Thread-safe sliding-window per-user rate limiter."""

    def __init__(self, max_requests: int, window_seconds: int = 60):
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._lock = threading.Lock()
        self._timestamps: dict[int, deque[float]] = {}

    def check_and_record(self, user_id: int) -> None:
        now = time.monotonic()
        cutoff = now - self._window_seconds

        with self._lock:
            history = self._timestamps.setdefault(user_id, deque())
            while history and history[0] <= cutoff:
                history.popleft()

            if len(history) >= self._max_requests:
                raise AIRateLimitError(
                    f"Too many AI requests. Limit is {self._max_requests} requests per minute."
                )

            history.append(now)


class CentralAIService:
    """Modular AI orchestration layer with validation, retries, and limits."""

    def __init__(
        self,
        settings: AISettings | None = None,
        provider_override: AIProvider | None = None,
    ):
        self._settings = settings or load_ai_settings()
        self._provider_override = provider_override
        self._rate_limiter = PerUserRateLimiter(
            max_requests=self._settings.user_requests_per_minute
        )
        self._concurrency_gate = threading.BoundedSemaphore(
            self._settings.max_concurrent_requests
        )

    @property
    def settings(self) -> AISettings:
        return self._settings

    def get_status_summary(self) -> dict[str, object]:
        """Return safe non-secret configuration status for health/UI checks."""
        return {
            "enabled": self._settings.ai_enabled,
            "provider": self._settings.provider,
            "model": self._settings.model,
            "configured": bool(self._settings.gemini_api_key)
            if self._settings.provider == "gemini"
            else False,
        }

    def _resolve_provider(self) -> AIProvider:
        if self._provider_override is not None:
            return self._provider_override

        if self._settings.provider == "gemini":
            if not self._settings.gemini_api_key:
                raise AIConfigurationError(
                    "GEMINI_API_KEY is not configured in the backend environment."
                )
            return GeminiAIProvider(api_key=self._settings.gemini_api_key)

        raise AIConfigurationError(
            f"Unsupported AI provider '{self._settings.provider}'."
        )

    def _validate_request(self, request: AIGenerationRequest) -> int:
        if not request.system_instruction.strip():
            raise AIValidationError("System instruction cannot be empty.")
        if not request.prompt.strip():
            raise AIValidationError("Prompt cannot be empty.")
        if len(request.prompt) > self._settings.max_input_chars:
            raise AIValidationError(
                f"Input exceeds maximum allowed limit of {self._settings.max_input_chars} characters."
            )

        requested_tokens = (
            request.max_output_tokens
            if request.max_output_tokens is not None
            else self._settings.max_output_tokens
        )
        return min(requested_tokens, self._settings.max_output_tokens)

    @staticmethod
    def _validate_output(
        raw_text: str,
        response_schema: type[SchemaT] | None,
    ) -> SchemaT | None:
        if response_schema is None:
            return None

        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if len(lines) >= 3 and lines[-1].strip().startswith("```"):
                cleaned = "\n".join(lines[1:-1]).strip()

        try:
            return response_schema.model_validate_json(cleaned)
        except ValidationError as exc:
            raise AIProviderError(
                "AI returned an invalid structured response format.",
                status_code=502,
            ) from exc

    def generate(
        self,
        user_id: int,
        request: AIGenerationRequest,
    ) -> AIGenerationResult:
        if not self._settings.ai_enabled:
            raise AIDisabledError(
                "AI features are currently disabled (AI_ENABLED=false)."
            )

        provider = self._resolve_provider()
        max_output_tokens = self._validate_request(request)
        self._rate_limiter.check_and_record(user_id)

        acquired = self._concurrency_gate.acquire(timeout=2.0)
        if not acquired:
            raise AIRateLimitError(
                "AI service is busy handling other requests. Please try again shortly."
            )

        start_time = time.monotonic()
        try:
            last_error: AIServiceError | None = None
            attempts = self._settings.max_retries + 1

            for attempt in range(attempts):
                try:
                    raw_text = provider.generate(
                        request=request,
                        model=self._settings.model,
                        timeout_ms=self._settings.timeout_ms,
                        max_output_tokens=max_output_tokens,
                    )
                    structured = self._validate_output(
                        raw_text,
                        request.response_schema,
                    )
                    elapsed_ms = int((time.monotonic() - start_time) * 1000)
                    logger.info(
                        "AI generation succeeded provider=%s model=%s user_id=%s latency_ms=%s",
                        provider.name,
                        self._settings.model,
                        user_id,
                        elapsed_ms,
                    )
                    return AIGenerationResult(
                        provider=provider.name,
                        model=self._settings.model,
                        text=raw_text,
                        structured_data=structured,
                    )
                except (AIRateLimitError, AITimeoutError, AIProviderError) as exc:
                    last_error = exc
                    if attempt + 1 >= attempts:
                        break
                    # Exponential backoff with small jitter for transient errors
                    backoff_seconds = (0.5 * (2**attempt)) + random.uniform(0.0, 0.25)
                    time.sleep(backoff_seconds)
                except AIServiceError:
                    # Do not retry configuration or validation failures
                    raise

            assert last_error is not None
            raise last_error
        except AIServiceError as exc:
            elapsed_ms = int((time.monotonic() - start_time) * 1000)
            logger.warning(
                "AI generation failed provider=%s model=%s user_id=%s status=%s error_type=%s latency_ms=%s",
                provider.name,
                self._settings.model,
                user_id,
                exc.status_code,
                type(exc).__name__,
                elapsed_ms,
            )
            raise
        finally:
            self._concurrency_gate.release()
