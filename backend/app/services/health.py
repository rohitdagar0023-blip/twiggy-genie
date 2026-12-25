"""Service helpers for runtime health checks."""

from app.database import (
    DatabaseConfigurationError,
    DatabaseConnectionError,
    validate_database_connection,
)


def check_database_connection() -> str:
    """Probe PostgreSQL without leaking credentials or internal stack traces."""
    try:
        validate_database_connection()
        return "ok"
    except DatabaseConfigurationError:
        return "not_configured"
    except DatabaseConnectionError:
        return "unavailable"
