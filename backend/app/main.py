"""FastAPI application entrypoint hosting Commerce REST API and MCP server (/mcp)."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api import api_router
from app.config import get_settings
from app.database import DatabaseConfigurationError, DatabaseConnectionError
from app.mcp import build_mcp_asgi_app
from app.schemas import HealthResponse
from app.services.health import check_database_connection

settings = get_settings()
_mcp_holder = {"app": build_mcp_asgi_app()}


async def _mcp_asgi_proxy(scope, receive, send):
    """Delegate requests to the active MCP ASGI instance for the current lifespan."""
    await _mcp_holder["app"](scope, receive, send)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage a fresh MCP SDK v2 session manager lifespan on each app startup."""
    mcp_app = build_mcp_asgi_app()
    _mcp_holder["app"] = mcp_app
    async with mcp_app.lifespan_context(app):
        yield


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 1. Commerce REST API module (/api/...)
app.include_router(api_router)


# Safe database exception handlers (never expose credentials or SQL internals)
@app.exception_handler(DatabaseConfigurationError)
async def handle_db_config_error(_request, _exc: DatabaseConfigurationError):
    return JSONResponse(
        status_code=503,
        content={"detail": {"code": "database_not_configured", "message": "Database is not configured."}},
    )


@app.exception_handler(DatabaseConnectionError)
async def handle_db_connection_error(_request, _exc: DatabaseConnectionError):
    return JSONResponse(
        status_code=503,
        content={"detail": {"code": "database_unavailable", "message": "Database is temporarily unavailable."}},
    )


@app.exception_handler(SQLAlchemyError)
async def handle_sqlalchemy_error(_request, _exc: SQLAlchemyError):
    return JSONResponse(
        status_code=503,
        content={"detail": {"code": "database_error", "message": "Database operation failed."}},
    )


# 2. Operational health endpoint for Render / load balancers
@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check() -> HealthResponse:
    db_status = check_database_connection()
    return HealthResponse(
        status="ok" if db_status == "ok" else "degraded",
        environment=settings.environment,
        database=db_status,
        mcp_endpoint="/mcp",
    )


# 3. Official MCP SDK v2 server mounted at exactly /mcp
app.mount("/mcp", _mcp_asgi_proxy)


@app.middleware("http")
async def normalize_exact_mcp_path(request, call_next):
    """Avoid Starlette 307 trailing-slash redirect on exact /mcp requests."""
    if request.scope.get("path") == "/mcp":
        request.scope["path"] = "/mcp/"
    return await call_next(request)
