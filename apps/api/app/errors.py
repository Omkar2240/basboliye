from fastapi import HTTPException


class BasboliyeError(Exception):
    """Base domain error with HTTP status and actionable user-facing detail."""

    def __init__(self, status_code: int, code: str, message: str, action_hint: str | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.action_hint = action_hint

    def to_http_exception(self) -> HTTPException:
        return HTTPException(
            status_code=self.status_code,
            detail={
                "code": self.code,
                "message": self.message,
                "action_hint": self.action_hint,
            },
        )


class ServiceConfigError(BasboliyeError):
    """Raised when a required API key or service credential is not configured."""

    def __init__(self, service_name: str, env_var: str):
        super().__init__(
            status_code=503,
            code="SERVICE_NOT_CONFIGURED",
            message=f"{service_name} is not configured ({env_var} is missing).",
            action_hint=f"Set {env_var} in the backend .env file and restart the API.",
        )


class TranscriptionError(BasboliyeError):
    """Raised when Sarvam AI speech-to-text fails or returns unclear/empty audio."""

    def __init__(self, message: str, code: str = "TRANSCRIPTION_FAILED", action_hint: str | None = None):
        super().__init__(
            status_code=422 if code == "UNCLEAR_AUDIO" else 502,
            code=code,
            message=message,
            action_hint=action_hint or "Please speak again clearly in a quieter spot.",
        )


class IntentExtractionError(BasboliyeError):
    """Raised when Inception Labs intent extraction fails."""

    def __init__(self, message: str):
        super().__init__(
            status_code=502,
            code="INTENT_EXTRACTION_FAILED",
            message=message,
            action_hint="Check INCEPTION_API_KEY and try again.",
        )


class ProviderAuthError(BasboliyeError):
    """Raised when Swiggy OAuth token is missing or expired."""

    def __init__(self, message: str = "Swiggy account is not connected."):
        super().__init__(
            status_code=401,
            code="SWIGGY_AUTH_REQUIRED",
            message=message,
            action_hint="Connect your Swiggy account via OAuth to search live restaurants.",
        )


class ExternalProviderError(BasboliyeError):
    """Raised when an external provider (Swiggy MCP / Supabase) returns an error."""

    def __init__(self, provider: str, message: str):
        super().__init__(
            status_code=502,
            code="EXTERNAL_PROVIDER_ERROR",
            message=f"{provider} error: {message}",
            action_hint="Verify your connection and credentials, then retry.",
        )
