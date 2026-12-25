"""Swagger-documented REST endpoints for shopping cart management."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.commerce import (
    CartItemAddRequest,
    CartItemUpdateRequest,
    CartResponse,
)
from app.schemas.engagement import CartSuggestionsResponse
from app.services.analytics_service import track_event
from app.services.auth_service import AuthenticatedPrincipal
from app.services.cart_service import (
    add_item_to_cart,
    get_cart,
    remove_cart_item,
    update_cart_item_quantity,
)
from app.services.policy import CommerceError
from app.services.upsell_service import get_cart_suggestions

router = APIRouter(prefix="/cart", tags=["cart"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    ) from exc


@router.get(
    "",
    response_model=CartResponse,
    summary="View cart",
    description="Return the authenticated user's cart with live price comparisons, ETA, and warnings.",
)
def view_cart(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> CartResponse:
    return get_cart(db, principal.user_id)


@router.post(
    "/items",
    response_model=CartResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add cart item",
    description=(
        "Add a dish to the cart after checking restaurant availability (is_open and open_hours), "
        "saved profile diet, and blocked allergens. Stores the menu price snapshot at add time."
    ),
)
def add_cart_item(
    payload: CartItemAddRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> CartResponse:
    try:
        return add_item_to_cart(
            db,
            principal.user_id,
            payload.dish_id,
            payload.quantity,
            replace_cart=payload.replace_cart,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.patch(
    "/items/{item_id}",
    response_model=CartResponse,
    summary="Update cart item quantity",
    description="Update an item's quantity (0 removes it). Revalidates availability and profile rules.",
)
def update_cart_item(
    item_id: uuid.UUID,
    payload: CartItemUpdateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> CartResponse:
    try:
        return update_cart_item_quantity(
            db,
            principal.user_id,
            item_id,
            payload.quantity,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.delete(
    "/items/{item_id}",
    response_model=CartResponse,
    summary="Remove cart item",
    description="Remove an item from the authenticated user's cart.",
)
def delete_cart_item(
    item_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> CartResponse:
    try:
        return remove_cart_item(db, principal.user_id, item_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/suggestions",
    response_model=CartSuggestionsResponse,
    summary="Complement Your Cart (optional safe add-ons)",
    description=(
        "Returns optional same-restaurant additions respecting diet, allergens, open status, "
        "and remaining budget headroom. Never auto-adds items."
    ),
)
def cart_suggestions(
    limit: int = Query(default=3, ge=1, le=6),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> CartSuggestionsResponse:
    try:
        resp = get_cart_suggestions(db, principal.user_id, limit=limit)
        if resp.total > 0 and resp.restaurant_id:
            track_event(
                db,
                event_name="addon_suggested",
                user_id=principal.user_id,
                source="api",
                properties={
                    "restaurant_id": resp.restaurant_id,
                    "result_count": resp.total,
                    "remaining_budget_inr": resp.budget_remaining_inr,
                },
            )
        return resp
    except CommerceError as exc:
        _raise_http(exc)
