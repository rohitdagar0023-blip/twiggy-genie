"""ASGI bearer token authentication middleware and identity context for /mcp."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from contextvars import ContextVar
import json
from typing import Any

from app.api.deps import extract_bearer_token
from app.database import SessionLocal
from app.services.auth_service import (
    AuthenticatedPrincipal,
    AuthError,
    resolve_token_identity,
)

# Current authenticated principal for the active MCP request/tool call.
_current_mcp_principal: ContextVar[AuthenticatedPrincipal | None] = ContextVar(
    "current_mcp_principal", default=None
)

ASGIApp = Callable[[dict[str, Any], Callable[[], Awaitable[dict[str, Any]]], Callable[[dict[str, Any]], Awaitable[None]]], Awaitable[None]]


def get_current_mcp_principal() -> AuthenticatedPrincipal:
    """Return the verified principal inside an MCP tool execution context."""
    principal = _current_mcp_principal.get()
    if principal is None:
        raise AuthError("Unauthenticated MCP tool call.", status_code=401)
    return principal


async def _send_unauthorized(send: Callable[[dict[str, Any]], Awaitable[None]], message: str) -> None:
    body = json.dumps({"detail": message}).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": 401,
            "headers": [
                (b"content-type", b"application/json"),
                (b"www-authenticate", b"Bearer"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


class MCPBearerAuthMiddleware:
    """Pure ASGI middleware enforcing Bearer token authentication on every /mcp request.

    Resolves identity from the SHA-256 token hash in PostgreSQL `access_tokens`.
    Works seamlessly with both regular user tokens and POST /api/eval/token tokens.
    """

    def __init__(self, app: ASGIApp, lifespan_context: Any) -> None:
        self.app = app
        self.lifespan_context = lifespan_context

    async def __call__(
        self,
        scope: dict[str, Any],
        receive: Callable[[], Awaitable[dict[str, Any]]],
        send: Callable[[dict[str, Any]], Awaitable[None]],
    ) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", ()))
        raw_auth = headers.get(b"authorization")
        auth_header = raw_auth.decode("latin-1") if raw_auth is not None else None

        try:
            raw_token = extract_bearer_token(auth_header)
            with SessionLocal() as db:
                principal = resolve_token_identity(db, raw_token)
        except AuthError as exc:
            await _send_unauthorized(send, exc.message)
            return

        token_ctx = _current_mcp_principal.set(principal)
        scope.setdefault("state", {})["principal"] = principal
        try:
            await self.app(scope, receive, send)
        finally:
            _current_mcp_principal.reset(token_ctx)
