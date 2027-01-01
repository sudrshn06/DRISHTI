"""
DRISHTI Backend — Application Configuration

Reads environment variables using Pydantic Settings.
"""

from ipaddress import ip_network
from urllib.parse import urlsplit

from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError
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
    drishti_release: bool = False
    forwarded_allow_ips: str = "127.0.0.1"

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
    export_requests_per_minute: int = Field(12, ge=1, le=120)
    history_requests_per_minute: int = Field(60, ge=1, le=600)
    login_requests_per_minute: int = Field(20, ge=1, le=600)
    registration_requests_per_minute: int = Field(5, ge=1, le=100)
    allowed_mime_types: list[str] = ["image/jpeg", "image/png"]

    # Optional Gemini package understanding (advisory observations only)
    gemini_enabled: bool = False
    gemini_processing_approved: bool = False
    gemini_daily_request_limit: int = Field(0, ge=0)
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
    jwt_access_token_expire_minutes: int = Field(60, ge=1, le=1440)

    @property
    def production(self):
        return self.app_env.strip().lower() in {"production", "prod"}

    @model_validator(mode="after")
    def production_security(self):
        if self.app_env.strip().lower() not in {"development", "dev", "test", "testing", "production", "prod"}:
            raise ValueError("Unknown APP_ENV.")
        if any("*" in origin for origin in self.cors_origins):
            raise ValueError("Explicit CORS origins are required.")
        if not self.production:
            if self.drishti_release:
                raise ValueError("Release images require production mode.")
            return self

        self.app_debug = False
        key = self.jwt_secret_key.strip()
        if len(key.encode()) < 32 or "change_me" in key.lower() or "drishti_dev_insecure" in key.lower():
            raise ValueError("Production requires a private JWT signing key of at least 32 bytes.")
        try:
            db = make_url(self.database_url)
        except (ArgumentError, ValueError):
            raise ValueError("Invalid production database configuration.") from None
        if (db.drivername not in {"postgresql", "postgresql+psycopg2"} or not db.host
                or not db.username or not db.database or db.query.get("sslmode") != "verify-full"
                or set(db.query).intersection({"host", "hostaddr", "service", "dbname", "password", "user"})):
            raise ValueError("Production requires an explicit PostgreSQL host and sslmode=verify-full.")
        if (not self.minio_secure or "minio_endpoint" not in self.model_fields_set
                or not self.minio_endpoint.strip() or not self.minio_bucket_name.strip()):
            raise ValueError("Production requires a configured TLS object store.")
        if not self.minio_access_key.strip() or self.minio_access_key.lower() in {"minioadmin", "drishti_minio"}:
            raise ValueError("Provision a dedicated object storage identity.")
        secrets = [key, (db.password or "").strip(), self.minio_secret_key.strip()]
        if self.admin_bootstrap_password:
            secrets.append(self.admin_bootstrap_password.strip())
        if self.gemini_enabled:
            secrets.append(self.gemini_api_key.strip())
        if (len(set(secrets)) != len(secrets)
                or any(len(v) < 16 or len(set(v)) < 6 or "change_me" in v.lower()
                       or "drishti_minio_secret" in v.lower() or "admin_example_secret" in v.lower() for v in secrets)):
            raise ValueError("Supply distinct, non-example production credentials for all enabled services.")
        if not self.cors_origins:
            raise ValueError("At least one HTTPS portal origin is required.")
        for origin in self.cors_origins:
            parsed = urlsplit(origin)
            if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
                    or origin != "https://" + parsed.netloc or parsed.hostname in {"localhost", "127.0.0.1", "::1"}
                    or any(c.isspace() for c in origin) or parsed.port == 0):
                raise ValueError("Use explicit HTTPS portal origins without paths or credentials.")
        for proxy in self.forwarded_allow_ips.split(","):
            if not ip_network(proxy.strip()).prefixlen:
                raise ValueError("Trust only the ingress proxy addresses.")
        return self

    # Optional Bootstrap Admin (loaded via environment)
    admin_bootstrap_username: str = ""
    admin_bootstrap_password: str = ""
    admin_bootstrap_email: str = ""


settings = Settings()
