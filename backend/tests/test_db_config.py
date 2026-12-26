"""Tests for production DATABASE_URL validation, redaction, SSL, and dry-run seeding."""

from __future__ import annotations

from pathlib import Path
import subprocess
import sys

import pytest
from pydantic import ValidationError

from app.config import Settings, normalize_postgres_url, redact_database_url
from app.services.health import check_database_connection


def test_no_hardcoded_database_password_in_defaults():
    s = Settings(_env_file=None, database_url="")
    assert s.database_url == ""
    assert s.is_database_configured is False
    assert s.redacted_database_url == "<unset>"


def test_supabase_url_normalization_and_sslmode_enforcement():
    raw = "postgres://postgres.abc:SuperSecretPass@aws-0-eu-west-1.pooler.supabase.com:6543/postgres"
    normalized = normalize_postgres_url(raw)
    assert normalized.startswith("postgresql+psycopg://")
    assert "sslmode=require" in normalized

    # Preserve explicit sslmode when already provided
    explicit = "postgresql://postgres.abc:pw@db.xyz.supabase.co:5432/postgres?sslmode=verify-full"
    assert "sslmode=verify-full" in normalize_postgres_url(explicit)
    assert "sslmode=require" not in normalize_postgres_url(explicit)


def test_redact_database_url_never_leaks_password():
    raw = "postgresql+psycopg://postgres.abc:MyTopSecret123!@aws-0-eu-west-1.pooler.supabase.com:6543/postgres"
    redacted = redact_database_url(raw)
    assert "MyTopSecret123!" not in redacted
    assert "***" in redacted
    assert "aws-0-eu-west-1.pooler.supabase.com:6543/postgres" in redacted


def test_production_environment_requires_database_url_and_secrets():
    with pytest.raises(ValidationError, match="DATABASE_URL must be set"):
        Settings(
            _env_file=None,
            environment="production",
            database_url="",
            jwt_secret_key="a" * 32,
            eval_token_secret="b" * 32,
        )

    with pytest.raises(ValidationError, match="JWT_SECRET_KEY must be set"):
        Settings(
            _env_file=None,
            environment="production",
            database_url="postgresql://u:p@db.example.supabase.co:5432/postgres",
            jwt_secret_key="",
            eval_token_secret="b" * 32,
        )

    with pytest.raises(ValidationError, match="at least 32 characters"):
        Settings(
            _env_file=None,
            environment="production",
            database_url="postgresql://u:p@db.example.supabase.co:5432/postgres",
            jwt_secret_key="too-short",
            eval_token_secret="b" * 32,
        )

    with pytest.raises(ValidationError, match="must use postgresql"):
        Settings(_env_file=None, database_url="sqlite:///local.db")


def test_health_reports_not_configured_when_db_unset(monkeypatch):
    import app.database as db_mod

    monkeypatch.setattr(db_mod, "engine", None)
    assert check_database_connection() == "not_configured"


def test_seed_script_dry_run_validates_dataset_without_db():
    project_root = Path(__file__).resolve().parent.parent.parent
    result = subprocess.run(
        [sys.executable, str(project_root / "scripts" / "seed.py"), "--dry-run"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "DRY RUN" in result.stdout
    assert "120" in result.stdout
    assert "3000" in result.stdout
    assert "3133" in result.stdout
