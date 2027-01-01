"""
DRISHTI Backend — Application Configuration

Reads environment variables using Pydantic Settings.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field, model_validator


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        hide_input_in_errors=True,
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    app_debug: bool = False

    # Database
    database_url: str = "postgresql://drishti:drishti@localhost:5432/drishti"

    # CORS
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://192.168.29.207:3000",
    ]

    # OCR Limits
    max_upload_size_mb: int = Field(10, ge=1, le=32)
    ocr_requests_per_minute: int = Field(10, ge=1, le=600)
    max_ocr_lines: int = Field(512, ge=1, le=2048)
    login_requests_per_minute: int = Field(20, ge=1, le=600)
    registration_requests_per_minute: int = Field(5, ge=1, le=100)
    allowed_mime_types: list[str] = ["image/jpeg", "image/png"]

    # Optional Gemini package understanding (advisory observations only)
    gemini_enabled: bool = False
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3-flash-preview"
    gemini_timeout_seconds: float = 12.0
    gemini_context_min_confidence: float = 0.75

    # MinIO / S3 Object Storage
    minio_endpoint: str = "minio:9000"
    minio_access_key: str = ""
    minio_secret_key: str = ""
    minio_bucket_name: str = "drishti-captures"
    minio_secure: bool = False

    # Authentication & JWT
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60

    @model_validator(mode="after")
    def production_security(self):
        if self.app_env.strip().lower() in {"production", "prod"}:
            self.app_debug = False
            key = self.jwt_secret_key.strip()
            if len(key.encode()) < 32 or "change_me_in_production" in key.lower() or "drishti_dev_insecure" in key.lower():
                raise ValueError("Production requires a private JWT signing key of at least 32 bytes.")
        return self

    # Optional Bootstrap Admin (loaded via environment)
    admin_bootstrap_username: str = ""
    admin_bootstrap_password: str = ""
    admin_bootstrap_email: str = ""


settings = Settings()
