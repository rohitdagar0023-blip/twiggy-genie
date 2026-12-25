"""Tests for official MCP Python SDK v2 server at /mcp (exact 8 tools + auth + security)."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from mcp.server.mcpserver.exceptions import ToolError
import pytest
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.config import Settings
from app.database import engine
from app.main import app
from app.mcp.auth import _current_mcp_principal
from app.mcp.server import REQUIRED_TOOL_NAMES, build_mcp_asgi_app, mcp_server
from app.services.auth_service import AuthenticatedPrincipal


@pytest.mark.asyncio
async def test_mcp_exposes_exact_eight_tools_with_strong_schemas():
    tools = await mcp_server.list_tools()
    tool_names = [t.name for t in tools]

    assert len(tool_names) == 8
    assert set(tool_names) == set(REQUIRED_TOOL_NAMES)

    by_name = {t.name: t for t in tools}
    for name, tool in by_name.items():
        assert tool.description, f"Tool {name} must have a clear description"
        input_schema = tool.input_schema
        props = input_schema.get("properties", {}) if isinstance(input_schema, dict) else {}
        assert "user_id" not in props, f"Tool {name} must never accept arbitrary user_id"
        assert tool.output_schema is not None, f"Tool {name} must expose structured output schema"

    # place_order MUST require confirmation_id
    place_schema = by_name["place_order"].input_schema
    assert "confirmation_id" in place_schema.get("required", [])
    assert place_schema["properties"]["confirmed"].get("default") is False

    # add_to_cart MUST require dish_id
    add_schema = by_name["add_to_cart"].input_schema
    assert "dish_id" in add_schema.get("required", [])

    # get_menu MUST require restaurant_id
    menu_schema = by_name["get_menu"].input_schema
    assert "restaurant_id" in menu_schema.get("required", [])

    # track_order and cancel_order MUST require order_id
    assert "order_id" in by_name["track_order"].input_schema.get("required", [])
    assert "order_id" in by_name["cancel_order"].input_schema.get("required", [])


@pytest.mark.asyncio
async def test_mcp_tools_reject_unauthenticated_calls():
    token_ctx = _current_mcp_principal.set(None)
    try:
        for tool_name, args in (
            ("search_restaurants", {}),
            ("get_menu", {"restaurant_id": "R001"}),
            ("add_to_cart", {"dish_id": "D0001"}),
            ("view_cart", {}),
            ("preview_order", {}),
            ("place_order", {"confirmation_id": "x" * 24, "confirmed": True}),
            ("track_order", {"order_id": str(uuid.uuid4())}),
            ("cancel_order", {"order_id": str(uuid.uuid4())}),
        ):
            with pytest.raises(ToolError, match="auth_error|Unauthenticated"):
                await mcp_server.call_tool(tool_name, args)
    finally:
        _current_mcp_principal.reset(token_ctx)


@pytest.mark.asyncio
async def test_mcp_tools_delegate_to_services_with_token_user_id(monkeypatch):
    captured: list[tuple[str, uuid.UUID]] = []
    fake_user_id = uuid.uuid4()
    fake_principal = AuthenticatedPrincipal(
        user_id=fake_user_id,
        email="mcp@example.com",
        role="eval",
        token_id=uuid.uuid4(),
        token_type="eval",
        scopes=("commerce:read", "commerce:write", "mcp"),
    )

    from app.mcp import tools as mcp_tools
    from app.schemas.commerce import CartResponse, RestaurantListResponse

    class _DummySession:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    monkeypatch.setattr(mcp_tools, "SessionLocal", lambda: _DummySession())

    def _fake_search(db, user_id, **kwargs):
        captured.append(("search_restaurants", user_id))
        return RestaurantListResponse(total=0, items=[])

    def _fake_view_cart(db, user_id, **kwargs):
        captured.append(("view_cart", user_id))
        return CartResponse(items=[], item_count=0, subtotal_amount=0)

    def _fake_place_order(db, user_id, **kwargs):
        captured.append(("place_order", user_id))
        from app.services.policy import CommerceError

        raise CommerceError("Invalid confirmation token.", status_code=400, code="invalid_confirmation_token")

    monkeypatch.setattr(mcp_tools, "svc_search_restaurants", _fake_search)
    monkeypatch.setattr(mcp_tools, "get_cart", _fake_view_cart)
    monkeypatch.setattr(mcp_tools, "svc_place_order", _fake_place_order)

    token_ctx = _current_mcp_principal.set(fake_principal)
    try:
        res_search = await mcp_server.call_tool("search_restaurants", {"city": "Bengaluru"})
        assert res_search.structured_content is not None

        res_cart = await mcp_server.call_tool("view_cart", {})
        assert res_cart.structured_content is not None

        with pytest.raises(ToolError, match="invalid_confirmation_token"):
            await mcp_server.call_tool(
                "place_order",
                {"confirmation_id": "fake-confirmation-token-12345", "confirmed": True},
            )
    finally:
        _current_mcp_principal.reset(token_ctx)

    assert captured == [
        ("search_restaurants", fake_user_id),
        ("view_cart", fake_user_id),
        ("place_order", fake_user_id),
    ]


def test_mcp_dns_rebinding_protection_and_render_hostname():
    s = Settings(render_external_hostname="twiggy-api.onrender.com")
    assert "twiggy-api.onrender.com" in s.mcp_allowed_host_list
    assert "twiggy-api.onrender.com:*" in s.mcp_allowed_host_list

    mcp_app = build_mcp_asgi_app()
    assert mcp_app is not None
    assert callable(mcp_app.lifespan_context)


def test_mcp_exact_endpoint_rejects_unauthenticated_without_redirect():
    with TestClient(app) as client:
        resp = client.post("/mcp", follow_redirects=False)
        assert resp.status_code == 401
        assert resp.headers.get("www-authenticate") == "Bearer"


@pytest.fixture(scope="module")
def db_available():
    if engine is None:
        pytest.skip("DATABASE_URL is not configured.")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:
        pytest.skip(f"PostgreSQL database is not reachable: {exc}")


def test_mcp_authenticated_streamable_http_rejects_bad_host(db_available):
    with TestClient(app) as client:
        res = client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru"},
        )
        assert res.status_code == 200
        token = res.json()["token"]
        evil = client.post(
            "/mcp",
            follow_redirects=False,
            headers={
                "Authorization": f"Bearer {token}",
                "Host": "evil.attacker.example",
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
        assert evil.status_code == 421
