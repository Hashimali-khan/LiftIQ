from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        extra="ignore",
    )
    # Supabase
    database_url: SecretStr = SecretStr("")
    supabase_url: str = ""
    supabase_jwt_secret: SecretStr = SecretStr("")  # legacy HS256 projects only
    supabase_service_role_key: SecretStr = SecretStr("")

    # AI. Model names come from the environment only.
    ai_provider: Literal["gemini", "grok"] = "gemini"
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = ""
    xai_api_key: SecretStr = SecretStr("")
    xai_model: str = ""
    ai_timeout_seconds: float = Field(default=30, ge=1, le=120)
    ai_hourly_limit: int = Field(default=10, ge=1)
    ai_daily_limit: int = Field(default=50, ge=1)

    allowed_origins: list[str] = ["http://localhost:3000"]
