"""Commerce REST API router composition module."""

from fastapi import APIRouter

from app.api.analytics import router as analytics_router
from app.api.auth import router as auth_router
from app.api.cart import router as cart_router
from app.api.catalog import router as catalog_router
from app.api.conversations import router as conversations_router
from app.api.discovery import router as discovery_router
from app.api.eval_auth import router as eval_auth_router
from app.api.orders import router as orders_router

api_router = APIRouter(prefix="/api")
api_router.include_router(auth_router)
api_router.include_router(eval_auth_router)
api_router.include_router(catalog_router)
api_router.include_router(discovery_router)
api_router.include_router(conversations_router)
api_router.include_router(cart_router)
api_router.include_router(orders_router)
api_router.include_router(analytics_router)
