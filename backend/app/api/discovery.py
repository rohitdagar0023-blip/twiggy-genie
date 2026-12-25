"""Authenticated discovery REST endpoints: Smart Picks, Quick Bites, Budget Meals & Smart Combos."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.engagement import (
    RecommendationCollection,
    RecommendationsResponse,
    SmartCombosResponse,
)
from app.services.analytics_service import track_event
from app.services.auth_service import AuthenticatedPrincipal
from app.services.policy import CommerceError
from app.services.recommendation_service import get_recommendations
from app.services.upsell_service import get_smart_combos

router = APIRouter(tags=["discovery"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    ) from exc


@router.get(
    "/recommendations",
    response_model=RecommendationsResponse,
    summary="Get personalized discovery recommendations",
    description=(
        "Two-stage discovery pipeline: hard safety/availability filters (city, open status, "
        "saved diet, blocked allergens, price cap) followed by deterministic ranking and "
        "diversity deduplication. Supports smart, quick_bites, budget, jain, and popular."
    ),
)
def recommendations(
    collection: RecommendationCollection = Query(default="smart"),
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    max_price: int | None = Query(default=None, gt=0),
    limit: int = Query(default=6, ge=1, le=12),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> RecommendationsResponse:
    try:
        resp = get_recommendations(
            db,
            principal.user_id,
            collection=collection,
            city=city,
            cuisine=cuisine,
            max_price=max_price,
            limit=limit,
        )
        track_event(
            db,
            event_name="home_rail_viewed",
            user_id=principal.user_id,
            source="api",
            properties={
                "collection": collection,
                "city": resp.city,
                "result_count": resp.total,
                "budget_cap_inr": resp.budget_cap_inr,
            },
        )
        return resp
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/combos",
    response_model=SmartCombosResponse,
    summary="Get Smart Combos (real combined prices & ETA, zero invented discounts)",
    description=(
        "Constructs same-restaurant combinations of real eligible dishes respecting diet, "
        "allergens, open status, and budget. Combined price equals the exact sum of menu prices."
    ),
)
def smart_combos(
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    max_budget: int | None = Query(default=None, gt=0),
    limit: int = Query(default=4, ge=1, le=8),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> SmartCombosResponse:
    try:
        resp = get_smart_combos(
            db,
            principal.user_id,
            city=city,
            cuisine=cuisine,
            max_budget=max_budget,
            limit=limit,
        )
        track_event(
            db,
            event_name="home_rail_viewed",
            user_id=principal.user_id,
            source="api",
            properties={
                "collection": "combos",
                "city": resp.city,
                "result_count": resp.total,
                "budget_cap_inr": resp.budget_cap_inr,
            },
        )
        return resp
    except CommerceError as exc:
        _raise_http(exc)
