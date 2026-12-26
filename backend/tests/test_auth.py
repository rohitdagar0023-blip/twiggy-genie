"""Tests for auth endpoints, POST /api/eval/token, token reuse prevention, and user isolation."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import uuid

from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from sqlalchemy import delete, select, text
from sqlalchemy.exc import OperationalError

from app.api.deps import extract_bearer_token
from app.database import SessionLocal, engine
from app.main import app
from app.models import AccessToken, Address, User, UserProfile
from app.schemas.auth import EvalTokenRequest, EvalTokenResponse, SignupRequest
from app.services.auth_service import (
    AuthError,
    generate_opaque_token,
    hash_password,
    hash_token,
    revoke_token,
    verify_password,
)

# ---------------------------------------------------------------------------
# Pure unit tests (no live PostgreSQL required)
# ---------------------------------------------------------------------------


def test_eval_token_request_defaults_budget_to_500():
    req = EvalTokenRequest(diet="veg", allergens=["peanut"], city="Bengaluru")
    assert req.budget == 500
    assert req.allergens == ["peanut"]
    assert req.city == "Bengaluru"


@pytest.mark.parametrize("diet", ["veg", "jain", "eggetarian", "nonveg"])
def test_eval_token_request_accepts_all_four_diets(diet: str):
    req = EvalTokenRequest(diet=diet, allergens=[], city="mumbai")
    assert req.diet.value == diet
    assert req.city == "Mumbai"


def test_eval_token_request_rejects_wrapped_profile():
    with pytest.raises(ValidationError):
        EvalTokenRequest.model_validate(
            {
                "profile": {
                    "diet": "veg",
                    "allergens": ["peanut"],
                    "city": "Bengaluru",
                    "budget": 500,
                }
            }
        )


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"diet": "keto", "allergens": [], "city": "Bengaluru"},
        {"diet": "egg", "allergens": [], "city": "Bengaluru"},
        {"diet": "veg", "allergens": ["unknown_allergen"], "city": "Bengaluru"},
        {"diet": "veg", "allergens": [], "city": "Kolkata"},
        {"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 0},
        {"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": -250},
    ],
)
def test_eval_token_request_rejects_invalid_profiles(bad_payload: dict):
    with pytest.raises(ValidationError):
        EvalTokenRequest.model_validate(bad_payload)


def test_eval_token_response_exact_keys():
    resp = EvalTokenResponse(token="abc123")
    assert resp.model_dump() == {"token": "abc123"}


def test_password_hashing_and_opaque_tokens():
    hashed = hash_password("StrongPass!123")
    assert hashed != "StrongPass!123"
    assert verify_password("StrongPass!123", hashed) is True
    assert verify_password("WrongPass!123", hashed) is False

    t1 = generate_opaque_token()
    t2 = generate_opaque_token()
    assert t1 != t2
    assert len(t1) >= 32
    assert hash_token(t1) != t1
    assert len(hash_token(t1)) == 64


def test_extract_bearer_token_validation():
    assert extract_bearer_token("Bearer my-token-123") == "my-token-123"
    assert extract_bearer_token("bearer my-token-123") == "my-token-123"
    for bad in (None, "", "Basic abc", "Bearer   ", "Token abc"):
        with pytest.raises(AuthError):
            extract_bearer_token(bad)


def test_signup_request_validation():
    with pytest.raises(ValidationError):
        SignupRequest.model_validate(
            {
                "email": "not-an-email",
                "password": "short",
                "city": "Bengaluru",
                "delivery_address": "12 MG Road",
                "diet": "veg",
            }
        )


# ---------------------------------------------------------------------------
# Live FastAPI + PostgreSQL integration tests (skipped if DB unreachable)
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def db_available():
    if engine is None:
        pytest.skip("DATABASE_URL is not configured.")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:
        pytest.skip(f"PostgreSQL database is not reachable: {exc}")


@pytest.fixture()
def client(db_available):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def cleanup_users(db_available):
    created_ids: list[uuid.UUID] = []
    yield created_ids
    if created_ids:
        with SessionLocal() as db:
            db.execute(delete(User).where(User.id.in_(created_ids)))
            db.commit()


def test_eval_token_creates_unique_user_and_returns_exact_token_key(client, cleanup_users):
    payload = {
        "diet": "veg",
        "allergens": ["peanut"],
        "city": "Bengaluru",
    }

    r1 = client.post("/api/eval/token", json=payload)
    r2 = client.post("/api/eval/token", json=payload)

    assert r1.status_code == 200
    assert r2.status_code == 200

    body1 = r1.json()
    body2 = r2.json()
    assert list(body1.keys()) == ["token"]
    assert list(body2.keys()) == ["token"]

    token1 = body1["token"]
    token2 = body2["token"]
    assert token1 != token2

    me1 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token1}"})
    me2 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token2}"})
    assert me1.status_code == 200
    assert me2.status_code == 200

    u1 = me1.json()
    u2 = me2.json()
    cleanup_users.extend([uuid.UUID(u1["id"]), uuid.UUID(u2["id"])])

    assert u1["id"] != u2["id"]
    assert u1["role"] == "eval"
    assert u1["profile"] == {
        "diet": "veg",
        "allergens": ["peanut"],
        "city": "Bengaluru",
        "default_budget": 500,
    }
    assert u1["default_address"] is not None
    assert u1["default_address"]["city"] == "Bengaluru"
    assert u1["default_address"]["lat"] is not None
    assert u1["default_address"]["lng"] is not None

    # Verify only the SHA-256 hash is persisted — never the raw token.
    with SessionLocal() as db:
        raw_match = db.scalar(select(AccessToken).where(AccessToken.jti_hash == token1))
        hash_match = db.scalar(select(AccessToken).where(AccessToken.jti_hash == hash_token(token1)))
        assert raw_match is None
        assert hash_match is not None
        assert hash_match.token_type == "eval"


def test_eval_token_rejects_invalid_and_wrapped_payloads(client):
    assert (
        client.post(
            "/api/eval/token",
            json={"profile": {"diet": "veg", "allergens": [], "city": "Bengaluru"}},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "paleo", "allergens": [], "city": "Bengaluru"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": ["shellfish_xyz"], "city": "Bengaluru"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": [], "city": "UnknownCity"},
        ).status_code
        == 422
    )


def test_signup_login_me_patch_addresses_and_user_isolation(client, cleanup_users):
    email_a = f"alice-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"bob-{uuid.uuid4().hex[:8]}@example.com"

    sa = client.post(
        "/api/auth/signup",
        json={
            "email": email_a,
            "password": "AlicePassword!123",
            "full_name": "Alice",
            "city": "Bengaluru",
            "delivery_address": "100 Indiranagar, Bengaluru",
            "lat": 12.9716,
            "lng": 77.5946,
            "diet": "jain",
            "allergens": ["gluten"],
            "default_budget": 450,
        },
    )
    sb = client.post(
        "/api/auth/signup",
        json={
            "email": email_b,
            "password": "BobPassword!123",
            "full_name": "Bob",
            "city": "Mumbai",
            "delivery_address": "20 Bandra West, Mumbai",
            "lat": 19.0596,
            "lng": 72.8295,
            "diet": "eggetarian",
            "allergens": ["dairy"],
            "default_budget": 700,
        },
    )
    assert sa.status_code == 201
    assert sb.status_code == 201

    id_a = uuid.UUID(sa.json()["user"]["id"])
    id_b = uuid.UUID(sb.json()["user"]["id"])
    cleanup_users.extend([id_a, id_b])

    token_a = sa.json()["token"]
    token_b = sb.json()["token"]

    # Duplicate email fails cleanly.
    dup = client.post(
        "/api/auth/signup",
        json={
            "email": email_a,
            "password": "AnotherPassword!123",
            "city": "Bengaluru",
            "delivery_address": "Other Road",
            "diet": "veg",
        },
    )
    assert dup.status_code == 409

    # Login issues a distinct fresh token (never reuses signup token).
    login_a = client.post(
        "/api/auth/login",
        json={"email": email_a, "password": "AlicePassword!123"},
    )
    assert login_a.status_code == 200
    assert login_a.json()["token"] != token_a

    # Wrong password returns 401.
    bad_login = client.post(
        "/api/auth/login",
        json={"email": email_a, "password": "WrongPassword!123"},
    )
    assert bad_login.status_code == 401

    # Patch Alice and add an address — Bob must remain completely isolated.
    patch_a = client.patch(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"diet": "veg", "default_budget": 600},
    )
    assert patch_a.status_code == 200
    assert patch_a.json()["profile"]["diet"] == "veg"
    assert patch_a.json()["profile"]["default_budget"] == 600

    addr_a = client.post(
        "/api/auth/addresses",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "label": "Office",
            "address_line": "MG Road Tech Park",
            "city": "Bengaluru",
            "lat": 12.9756,
            "lng": 77.6066,
            "is_default": True,
        },
    )
    assert addr_a.status_code == 201

    me_b = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_b}"})
    assert me_b.status_code == 200
    assert me_b.json()["id"] == str(id_b)
    assert me_b.json()["profile"]["diet"] == "eggetarian"
    assert me_b.json()["profile"]["default_budget"] == 700
    assert len(me_b.json()["addresses"]) == 1
    assert me_b.json()["addresses"][0]["address_line"] == "20 Bandra West, Mumbai"


def test_revoked_and_expired_tokens_cannot_be_reused(client, cleanup_users):
    res = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": "Delhi", "budget": 800},
    )
    assert res.status_code == 200
    token = res.json()["token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    user_id = uuid.UUID(me.json()["id"])
    cleanup_users.append(user_id)

    # Revoking prevents reuse on both REST and /mcp.
    with SessionLocal() as db:
        assert revoke_token(db, token) is True

    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert client.post("/mcp/", headers={"Authorization": f"Bearer {token}"}).status_code == 401

    # Expired token is also rejected on both REST and /mcp.
    res2 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Pune"},
    )
    token2 = res2.json()["token"]
    me2 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token2}"})
    cleanup_users.append(uuid.UUID(me2.json()["id"]))

    with SessionLocal() as db:
        row = db.scalar(select(AccessToken).where(AccessToken.jti_hash == hash_token(token2)))
        assert row is not None
        row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()

    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token2}"}).status_code == 401
    assert client.post("/mcp/", headers={"Authorization": f"Bearer {token2}"}).status_code == 401


def test_mcp_endpoint_requires_valid_bearer_token(client, cleanup_users):
    # Unauthenticated and bogus tokens are rejected with 401 on exact /mcp (no 307 redirect).
    assert client.post("/mcp", follow_redirects=False).status_code == 401
    assert (
        client.post(
            "/mcp",
            headers={"Authorization": "Bearer not-a-real-token"},
            follow_redirects=False,
        ).status_code
        == 401
    )

    # Valid eval token passes MCP bearer auth middleware on exact /mcp (status != 401).
    res = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru"},
    )
    token = res.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    cleanup_users.append(uuid.UUID(me.json()["id"]))

    mcp_resp = client.post(
        "/mcp",
        follow_redirects=False,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
        },
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-03-26",
                "capabilities": {},
                "clientInfo": {"name": "pytest", "version": "0.1.0"},
            },
        },
    )
    assert mcp_resp.status_code not in (307, 401)


def test_logout_endpoint_revokes_bearer_token(client, cleanup_users):
    res = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Bengaluru"},
    )
    assert res.status_code == 200
    token = res.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    cleanup_users.append(uuid.UUID(me.json()["id"]))

    logout_resp = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert logout_resp.status_code == 200
    assert logout_resp.json()["ok"] is True
    assert logout_resp.json()["revoked"] is True

    # Token must be rejected immediately after logout.
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert client.post("/mcp", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_public_catalog_preview_works_without_auth_and_exposes_no_pii(client):
    resp = client.get("/api/catalog/public-preview?city=Bengaluru&limit=6")
    assert resp.status_code == 200
    body = resp.json()
    assert body["city"] == "Bengaluru"
    assert isinstance(body["restaurants"], list)
    assert isinstance(body["dishes"], list)
    assert body["total_restaurants"] >= 1
    assert "Mumbai" in body["late_night_cities"]
    # Zero user/token fields exposed
    for key in ("email", "user_id", "token", "address"):
        assert key not in body
