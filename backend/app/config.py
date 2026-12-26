"""Application configuration loaded securely from environment variables.

No database passwords, API keys, or signing secrets are embedded in source code.
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

_SUPABASE_HOST_SUFFIXES = (".supabase.co", ".pooler.supabase.com")


def normalize_postgres_url(value: str) -> str:
    """Normalize PostgreSQL URLs to psycopg3 and enforce sslmode=require for Supabase hosts."""
    url = value.strip()
    if not url:
        return ""

    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://") and "+psycopg" not in url:
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    if url.startswith("postgresql+psycopg://"):
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        if any(host.endswith(suffix) for suffix in _SUPABASE_HOST_SUFFIXES):
            query_params = dict(parse_qsl(parts.query, keep_blank_values=True))
            query_params.setdefault("sslmode", "require")
            url = urlunsplit(
                (parts.scheme, parts.netloc, parts.path, urlencode(query_params), parts.fragment)
            )

    return url


def redact_database_url(url: str) -> str:
    """Return a safe display string for DATABASE_URL with any password redacted."""
    cleaned = url.strip()
    if not cleaned:
        return "<unset>"
    try:
        parts = urlsplit(cleaned)
        if not parts.scheme or not parts.hostname:
            return "<invalid-url>"
        user = parts.username or ""
        auth = f"{user}:***@" if parts.password is not None else (f"{user}@" if user else "")
        port = f":{parts.port}" if parts.port else ""
        return f"{parts.scheme}://{auth}{parts.hostname}{port}{parts.path}"
    except Exception:
        return "<redacted-url>"


class Settings(BaseSettings):
    """Runtime settings for the Twiggy Commerce API and MCP server."""

    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Twiggy Genie Backend"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False

    # Database (required at runtime via DATABASE_URL env var — no hardcoded password)
    database_url: str = Field(
        default="",
        description="PostgreSQL connection string (Supabase Session/Transaction pooler or direct).",
    )
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=50)
    db_pool_recycle_seconds: int = Field(default=300, ge=30)
    db_connect_timeout_seconds: int = Field(default=10, ge=1, le=60)
    db_use_null_pool: bool = False

    # Auth & Eval Token Secrets (never hardcoded)
    jwt_secret_key: str = Field(
        default="",
        description="Strong random signing secret set via JWT_SECRET_KEY.",
    )
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60
    eval_token_secret: str = Field(
        default="",
        description="Shared secret set via EVAL_TOKEN_SECRET.",
    )

    # Gemini API (server-side only — never expose to browser)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # CORS & MCP transport security (DNS rebinding protection is always enabled)
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    mcp_allowed_hosts: str = "localhost:*,127.0.0.1:*,[::1]:*"
    mcp_allowed_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:6274,http://127.0.0.1:6274"
    )
    render_external_hostname: str = ""

    # Read-only seed dataset location
    data_dir: Path = BACKEND_DIR / "data"

    # ETA, charges & safety policy defaults (0 charges avoid inventing dataset fees)
    order_double_confirm_threshold_inr: int = 2000
    confirmation_ttl_minutes: int = 5
    delivery_fee_inr: int = 0
    packaging_fee_inr: int = 0
    tax_rate_percent: float = 0.0
    avg_delivery_speed_kmph: float = 24.0
    delivery_dispatch_buffer_minutes: int = 5

    @field_validator("database_url")
    @classmethod
    def validate_and_normalize_db_url(cls, value: str) -> str:
        normalized = normalize_postgres_url(value)
        if normalized and not normalized.startswith("postgresql+psycopg://"):
            raise ValueError(
                "DATABASE_URL must use postgresql://, postgres://, or postgresql+psycopg:// scheme."
            )
        return normalized

    @model_validator(mode="after")
    def validate_production_requirements(self) -> "Settings":
        if self.environment == "production":
            if not self.database_url:
                raise ValueError("DATABASE_URL must be set when ENVIRONMENT=production.")
            if not self.jwt_secret_key.strip():
                raise ValueError("JWT_SECRET_KEY must be set when ENVIRONMENT=production.")
            if len(self.jwt_secret_key.strip()) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be at least 32 characters when ENVIRONMENT=production."
                )
            if not self.eval_token_secret.strip():
                raise ValueError("EVAL_TOKEN_SECRET must be set when ENVIRONMENT=production.")
            if len(self.eval_token_secret.strip()) < 32:
                raise ValueError(
                    "EVAL_TOKEN_SECRET must be at least 32 characters when ENVIRONMENT=production."
                )
        return self

    @property
    def is_database_configured(self) -> bool:
        return bool(self.database_url.strip())

    @property
    def redacted_database_url(self) -> str:
        return redact_database_url(self.database_url)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def mcp_allowed_host_list(self) -> list[str]:
        hosts = [h.strip() for h in self.mcp_allowed_hosts.split(",") if h.strip()]
        if self.render_external_hostname.strip():
            render_host = self.render_external_hostname.strip()
            for candidate in (render_host, f"{render_host}:*"):
                if candidate not in hosts:
                    hosts.append(candidate)
        return hosts

    @property
    def mcp_allowed_origin_list(self) -> list[str]:
        return [o.strip() for o in self.mcp_allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
