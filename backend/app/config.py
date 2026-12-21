"""Application configuration using Pydantic settings."""

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_name: str = Field(default="harvik_space", alias="APP_NAME")
    app_version: str = Field(default="0.1.0", alias="APP_VERSION")
    environment: str = Field(default="development", alias="ENVIRONMENT")
    debug: bool = Field(default=False, alias="DEBUG")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")

    # Authentication
    secret_key: str = Field(
        default="dev-only-secret-key-change-me-32-chars-min",
        alias="SECRET_KEY",
    )
    algorithm: str = Field(default="HS256", alias="ALGORITHM")
    access_token_expire_minutes: int = Field(default=15, alias="ACCESS_TOKEN_EXPIRE_MINUTES")

    # Database
    postgres_db: str = Field(default="harvik_space", alias="POSTGRES_DB")
    postgres_user: str = Field(default="harvik_user", alias="POSTGRES_USER")
    postgres_password: str = Field(default="change_me", alias="POSTGRES_PASSWORD")
    postgres_host: str = Field(default="postgres", alias="POSTGRES_HOST")
    postgres_port: int = Field(default=5432, alias="POSTGRES_PORT")
    postgres_dsn: str | None = Field(default=None, alias="POSTGRES_DSN")

    # Redis
    redis_host: str = Field(default="redis", alias="REDIS_HOST")
    redis_port: int = Field(default=6379, alias="REDIS_PORT")
    redis_password: str | None = Field(default=None, alias="REDIS_PASSWORD")

    # LiveKit
    livekit_url: str = Field(default="ws://localhost:7880", alias="LIVEKIT_URL")
    livekit_public_url: str | None = Field(default=None, alias="LIVEKIT_PUBLIC_URL")
    livekit_api_key: str = Field(default="devkey", alias="LIVEKIT_API_KEY")
    livekit_api_secret: str = Field(
        default="devsecret_minimum_32_characters_long_change_me",
        alias="LIVEKIT_API_SECRET",
    )

    # CORS
    cors_origins_str: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
        alias="CORS_ORIGINS",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins string into a list."""
        return [origin.strip() for origin in self.cors_origins_str.split(",") if origin.strip()]

    # Rate limits (requests per window_seconds)
    rate_limit_login_max: int = Field(default=10, alias="RATE_LIMIT_LOGIN_MAX")
    rate_limit_login_ip_max: int = Field(default=200, alias="RATE_LIMIT_LOGIN_IP_MAX")
    rate_limit_login_window: int = Field(default=60, alias="RATE_LIMIT_LOGIN_WINDOW")
    rate_limit_token_max: int = Field(default=30, alias="RATE_LIMIT_TOKEN_MAX")
    rate_limit_token_window: int = Field(default=60, alias="RATE_LIMIT_TOKEN_WINDOW")
    rate_limit_upload_max: int = Field(default=20, alias="RATE_LIMIT_UPLOAD_MAX")
    rate_limit_upload_window: int = Field(default=60, alias="RATE_LIMIT_UPLOAD_WINDOW")
    rate_limit_invite_max: int = Field(default=30, alias="RATE_LIMIT_INVITE_MAX")
    rate_limit_invite_window: int = Field(default=60, alias="RATE_LIMIT_INVITE_WINDOW")

    # Server
    host: str = Field(default="0.0.0.0", alias="APP_HOST")
    port: int = Field(default=8000, alias="APP_PORT")

    # File Storage
    storage_type: str = Field(default="local", alias="STORAGE_TYPE")  # local or s3
    storage_path: str = Field(default="./storage", alias="STORAGE_PATH")
    max_file_size_mb: int = Field(default=25, alias="MAX_FILE_SIZE_MB")
    allowed_file_extensions: str = Field(
        default=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv",
        alias="ALLOWED_FILE_EXTENSIONS",
    )

    # S3-compatible Storage (production)
    s3_endpoint: str | None = Field(default=None, alias="S3_ENDPOINT")
    s3_bucket: str | None = Field(default=None, alias="S3_BUCKET")
    s3_region: str | None = Field(default=None, alias="S3_REGION")
    s3_access_key: str | None = Field(default=None, alias="S3_ACCESS_KEY")
    s3_secret_key: str | None = Field(default=None, alias="S3_SECRET_KEY")

    @model_validator(mode="after")
    def assemble_database_url(self) -> "Settings":
        """Build postgres_dsn from components and normalize optional S3 strings."""
        for attr in ("s3_endpoint", "s3_bucket", "s3_region", "s3_access_key", "s3_secret_key"):
            val = getattr(self, attr)
            if isinstance(val, str) and not val.strip():
                setattr(self, attr, None)
        if not self.postgres_dsn:
            self.postgres_dsn = (
                f"postgresql://{self.postgres_user}:{self.postgres_password}"
                f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
            )
        return self

    @property
    def effective_livekit_public_url(self) -> str:
        """Public WebSocket URL returned to browser clients."""
        return self.livekit_public_url or self.livekit_url

    @property
    def allowed_extensions_list(self) -> list[str]:
        """Parse comma-separated allowed extensions into a list."""
        return [ext.strip().lower() for ext in self.allowed_file_extensions.split(",") if ext.strip()]

    def validate_production_secrets(self) -> None:
        """Fail closed at startup if staging/production uses default or short secrets."""
        if self.environment.strip().lower() not in ("staging", "production"):
            return
        insecure_secret_defaults = {
            "change-me-secret-key",
            "dev-only-secret-key-change-me-32-chars-min",
            "change_me_to_at_least_32_random_characters_in_production",
        }
        if not self.secret_key or self.secret_key in insecure_secret_defaults or len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 non-default characters in staging/production")
        insecure_lk_defaults = {
            "devsecret_minimum_32_characters_long_change_me",
            "change_me_livekit_secret_at_least_32_characters",
        }
        if (
            not self.livekit_api_secret
            or self.livekit_api_secret in insecure_lk_defaults
            or len(self.livekit_api_secret) < 32
        ):
            raise ValueError("LIVEKIT_API_SECRET must be at least 32 non-default characters in staging/production")
        if not self.postgres_password or self.postgres_password in (
            "change_me",
            "change_me_in_production",
            "postgres",
            "password",
        ):
            raise ValueError("POSTGRES_PASSWORD must not use a default placeholder in staging/production")


# Singleton instance
settings = Settings()


def get_database_url() -> str:
    """Get the full database connection URL."""
    assert settings.postgres_dsn is not None
    return settings.postgres_dsn
