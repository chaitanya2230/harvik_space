"""Application configuration using Pydantic settings."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_prefix="HARVIK_",
        env_file=".env",
        env_file_encoding="utf-8",
    )

    # Application
    app_name: str = "harvik_space"
    app_version: str = "0.1.0"
    debug: bool = True
    log_level: str = "INFO"

    # Authentication
    secret_key: str = Field(default="change-me-secret-key", alias="SECRET_KEY")
    algorithm: str = Field(default="HS256", alias="ALGORITHM")
    access_token_expire_minutes: int = Field(default=15, alias="ACCESS_TOKEN_EXPIRE_MINUTES")

    # Database
    postgres_db: str = Field(default="harvik_space", alias="POSTGRES_DB")
    postgres_user: str = Field(default="harvik_user", alias="POSTGRES_USER")
    postgres_password: str = Field(default="change_me", alias="POSTGRES_PASSWORD")
    postgres_host: str = Field(default="postgres", alias="POSTGRES_HOST")
    postgres_port: int = Field(default=5432, alias="POSTGRES_PORT")
    postgres_dsn: str = Field(
        default="postgresql://harvik_user:change_me@postgres:5432/harvik_space",
        alias="POSTGRES_DSN",
    )

    # Redis
    redis_host: str = Field(default="redis", alias="REDIS_HOST")
    redis_port: int = Field(default=6379, alias="REDIS_PORT")
    redis_password: str = Field(default="change_me", alias="REDIS_PASSWORD")

    # CORS
    cors_origins_str: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        alias="CORS_ORIGINS",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins string into a list."""
        return [origin.strip() for origin in self.cors_origins_str.split(",") if origin.strip()]

    # Server
    host: str = Field(default="0.0.0.0", alias="APP_HOST")
    port: int = Field(default=8000, alias="APP_PORT")


# Singleton instance
settings = Settings()  # type: ignore[assignment]


def get_database_url() -> str:
    """Get the full database connection URL."""
    return settings.postgres_dsn