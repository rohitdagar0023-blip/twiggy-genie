"""SQLAlchemy 2.x PostgreSQL engine, declarative base, and validated session management."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


class DatabaseConfigurationError(RuntimeError):
    """Raised when DATABASE_URL is missing or invalid."""


class DatabaseConnectionError(RuntimeError):
    """Raised when PostgreSQL cannot be reached (never exposes credentials)."""


def _build_engine() -> Engine | None:
    settings = get_settings()
    if not settings.is_database_configured:
        return None

    connect_args: dict[str, object] = {
        # Disable psycopg3 prepared statements for Supabase PgBouncer transaction pooler (port 6543).
        "prepare_threshold": None,
        "connect_timeout": settings.db_connect_timeout_seconds,
    }
    kwargs: dict[str, object] = {
        "pool_pre_ping": True,
        "pool_recycle": settings.db_pool_recycle_seconds,
        "future": True,
        "connect_args": connect_args,
    }

    if settings.db_use_null_pool:
        kwargs["poolclass"] = NullPool
    else:
        kwargs["pool_size"] = settings.db_pool_size
        kwargs["max_overflow"] = settings.db_max_overflow

    return create_engine(settings.database_url, **kwargs)


engine: Engine | None = _build_engine()
SessionLocal = sessionmaker(autoflush=False, autocommit=False, expire_on_commit=False)
if engine is not None:
    SessionLocal.configure(bind=engine)


def require_engine() -> Engine:
    """Return the configured SQLAlchemy engine or raise a clear configuration error."""
    if engine is None:
        raise DatabaseConfigurationError(
            "DATABASE_URL is not configured. Set DATABASE_URL in your environment or .env file."
        )
    return engine


def validate_database_connection() -> None:
    """Verify DATABASE_URL is configured and PostgreSQL responds to SELECT 1."""
    settings = get_settings()
    active_engine = require_engine()
    try:
        with active_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise DatabaseConnectionError(
            f"Unable to connect to PostgreSQL at {settings.redacted_database_url}: {type(exc).__name__}"
        ) from exc


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy database session."""
    require_engine()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
