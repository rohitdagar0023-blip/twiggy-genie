"""Shared Pydantic v2 schemas and domain enums."""

from enum import StrEnum

from pydantic import BaseModel


class VegType(StrEnum):
    VEG = "veg"
    EGG = "egg"
    NONVEG = "nonveg"


class DietType(StrEnum):
    VEG = "veg"
    JAIN = "jain"
    EGGETARIAN = "eggetarian"
    NONVEG = "nonveg"


class OrderStatus(StrEnum):
    PLACED = "PLACED"
    ACCEPTED = "ACCEPTED"
    PREPARING = "PREPARING"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"


class HealthResponse(BaseModel):
    """Response payload for GET /health."""

    status: str
    environment: str
    database: str
    mcp_endpoint: str
