"""Commerce REST API package (logical module separate from MCP server)."""

from app.api.router import api_router

__all__ = ["api_router"]
