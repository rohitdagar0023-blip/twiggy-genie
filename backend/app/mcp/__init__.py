"""MCP server package (official MCP Python SDK v2, mounted at /mcp)."""

from app.mcp.server import build_mcp_asgi_app, mcp_server

__all__ = ["build_mcp_asgi_app", "mcp_server"]
