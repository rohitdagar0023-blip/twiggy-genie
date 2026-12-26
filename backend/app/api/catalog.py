"""Swagger-documented REST endpoints for restaurant discovery, menus, and dish search."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.commerce import (
    DishListResponse,
    PublicCatalogPreviewResponse,
    RestaurantListResponse,
    RestaurantMenuResponse,
    RestaurantSummary,
)
from app.services.auth_service import AuthenticatedPrincipal
from app.services.catalog_service import (
    get_public_catalog_preview,
    get_restaurant_detail,
    get_restaurant_menu,
    search_dishes,
    search_restaurants,
)
from app.services.policy import CommerceError

router = APIRouter(tags=["catalog"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    ) from exc


@router.get(
    "/catalog/public-preview",
    response_model=PublicCatalogPreviewResponse,
    summary="Public read-only catalog preview",
    description=(
        "Zero-PII read-only restaurant and dish preview for logged-out visitors so homepage "
        "cuisine cards and filter chips stay interactive. Descriptions remain wrapped as "
        "untrusted catalog data; cart and ordering still require authentication."
    ),
)
def public_catalog_preview(
    city: str | None = Query(default="Bengaluru", description="City name."),
    cuisine: str | None = Query(default=None, description="Cuisine filter."),
    q: str | None = Query(default=None, description="Keyword search in dish/restaurant name."),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    max_price: int | None = Query(default=None, gt=0),
    only_open: bool = Query(
        default=False,
        description="When true, excludes closed and outside-open-hours restaurants.",
    ),
    limit: int = Query(default=24, ge=1, le=60),
    db: Session = Depends(get_db),
) -> PublicCatalogPreviewResponse:
    return get_public_catalog_preview(
        db,
        city=city,
        cuisine=cuisine,
        q=q,
        min_rating=min_rating,
        max_price=max_price,
        only_open=only_open,
        limit=limit,
    )


@router.get(
    "/restaurants",
    response_model=RestaurantListResponse,
    summary="Search restaurants",
    description=(
        "Search restaurants with city, cuisine, keyword, rating, price band, open status, "
        "and Haversine ETA filtering. Defaults city to the authenticated user's profile. "
        "Descriptions are marked untrusted catalog data."
    ),
)
def list_restaurants(
    city: str | None = Query(default=None, description="City name (defaults to profile city)."),
    cuisine: str | None = Query(default=None, description="Cuisine filter."),
    q: str | None = Query(default=None, description="Keyword search in restaurant name/cuisine."),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    price_band: int | None = Query(default=None, ge=1, le=4),
    is_open: bool | None = Query(
        default=None,
        description="When true, filters strictly to currently orderable restaurants.",
    ),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> RestaurantListResponse:
    try:
        return search_restaurants(
            db,
            principal.user_id,
            city=city,
            cuisine=cuisine,
            q=q,
            min_rating=min_rating,
            price_band=price_band,
            is_open=is_open,
            max_eta_minutes=max_eta_minutes,
            limit=limit,
            offset=offset,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/restaurants/{restaurant_id}",
    response_model=RestaurantSummary,
    summary="Get restaurant details",
    description="Retrieve restaurant details by original dataset ID (e.g. R001).",
)
def get_restaurant(
    restaurant_id: str,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> RestaurantSummary:
    try:
        return get_restaurant_detail(db, principal.user_id, restaurant_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/restaurants/{restaurant_id}/menu",
    response_model=RestaurantMenuResponse,
    summary="Get restaurant menu",
    description=(
        "Retrieve a restaurant's menu strictly enforcing the authenticated user's saved "
        "diet and allergen restrictions. Caller parameters can narrow results but never "
        "override profile restrictions."
    ),
)
def get_menu(
    restaurant_id: str,
    veg_type: str | None = Query(default=None, description="veg, egg, or nonveg (intersected with profile)."),
    jain_friendly: bool | None = Query(default=None),
    max_price: int | None = Query(default=None, gt=0),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    spice_level: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    allergens: list[str] | None = Query(
        default=None,
        description="Additional allergens to exclude (always unioned with profile allergens).",
    ),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    q: str | None = Query(default=None, description="Dish name keyword filter."),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> RestaurantMenuResponse:
    try:
        return get_restaurant_menu(
            db,
            principal.user_id,
            restaurant_id,
            veg_type=veg_type,
            jain_friendly=jain_friendly,
            max_price=max_price,
            min_rating=min_rating,
            spice_level=spice_level,
            max_spice=max_spice,
            exclude_allergens=allergens,
            max_eta_minutes=max_eta_minutes,
            q=q,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/dishes",
    response_model=DishListResponse,
    summary="Search dishes",
    description=(
        "Search dishes across restaurants with city, cuisine, veg type, Jain friendly, "
        "max price, rating, spice level (0-5), excluded allergens, and Haversine ETA filtering. "
        "Authenticated user's profile diet and allergens are strictly enforced."
    ),
)
def list_dishes(
    city: str | None = Query(default=None, description="City name (defaults to profile city)."),
    cuisine: str | None = Query(default=None),
    q: str | None = Query(default=None, description="Keyword search in dish name."),
    veg_type: str | None = Query(default=None, description="veg, egg, or nonveg (intersected with profile)."),
    jain_friendly: bool | None = Query(default=None),
    max_price: int | None = Query(default=None, gt=0),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    spice_level: int | None = Query(default=None, ge=0, le=5),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    allergens: list[str] | None = Query(
        default=None,
        description="Additional allergens to exclude (always unioned with profile allergens).",
    ),
    max_eta_minutes: int | None = Query(default=None, ge=1, le=180),
    only_open: bool = Query(
        default=False,
        description="When true, excludes closed and outside-open-hours restaurants.",
    ),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> DishListResponse:
    try:
        return search_dishes(
            db,
            principal.user_id,
            city=city,
            cuisine=cuisine,
            q=q,
            veg_type=veg_type,
            jain_friendly=jain_friendly,
            max_price=max_price,
            min_rating=min_rating,
            spice_level=spice_level,
            min_spice=min_spice,
            max_spice=max_spice,
            exclude_allergens=allergens,
            max_eta_minutes=max_eta_minutes,
            only_open=only_open,
            limit=limit,
            offset=offset,
        )
    except CommerceError as exc:
        _raise_http(exc)
