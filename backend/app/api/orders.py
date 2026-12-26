"""Swagger-documented REST endpoints for order preview, placement, tracking, and cancellation."""

from __future__ import annotations

import asyncio
import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.commerce import (
    OrderCancelRequest,
    OrderListResponse,
    OrderPlaceRequest,
    OrderPreviewRequest,
    OrderPreviewResponse,
    OrderResponse,
)
from app.schemas.engagement import ReorderRequest, ReorderResponse
from app.services.analytics_service import track_event
from app.services.auth_service import AuthenticatedPrincipal
from app.services.upsell_service import reorder_previous_order
from app.services.order_service import (
    advance_order_status,
    cancel_order,
    get_order,
    list_orders,
    place_order,
    preview_order,
    sync_order_simulation,
)
from app.services.policy import CommerceError

router = APIRouter(prefix="/orders", tags=["orders"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    ) from exc


@router.post(
    "/preview",
    response_model=OrderPreviewResponse,
    summary="Preview an order",
    description=(
        "Validate the cart against restaurant open status, open_hours, diet, and allergens; "
        "compute authoritative total and Haversine ETA; and issue a single-use confirmation_token. "
        "Orders exceeding ₹2,000 require two explicit confirmations."
    ),
)
def preview(
    payload: OrderPreviewRequest = OrderPreviewRequest(),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderPreviewResponse:
    try:
        return preview_order(db, principal.user_id, address_id=payload.address_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.post(
    "",
    response_model=OrderResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Place an order",
    description=(
        "Atomically place an order after rechecking confirmation token, cart hash, restaurant "
        "availability (is_open & open_hours), and user profile diet/allergens. "
        "Starts in status PLACED and stores purchase-time price snapshots."
    ),
)
def create_order(
    payload: OrderPlaceRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderResponse:
    try:
        return place_order(
            db,
            principal.user_id,
            confirmation_token=payload.confirmation_token,
            confirmed=payload.confirmed,
            second_confirmed=payload.second_confirmed,
            budget_override_approved=payload.budget_override_approved,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "",
    response_model=OrderListResponse,
    summary="List user orders",
    description="Return orders belonging exclusively to the authenticated user.",
)
def get_orders(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderListResponse:
    return list_orders(db, principal.user_id, limit=limit, offset=offset)


@router.get(
    "/{order_id}",
    response_model=OrderResponse,
    summary="Track an order",
    description=(
        "Retrieve full order details, immutable item snapshots, and lifecycle event timeline. "
        "Optionally synchronizes deterministic time-based status progression."
    ),
)
def track_order(
    order_id: uuid.UUID,
    sync_status: bool = Query(
        default=True,
        description="Advance order deterministically if elapsed time crosses lifecycle thresholds.",
    ),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderResponse:
    try:
        if sync_status:
            return sync_order_simulation(db, principal.user_id, order_id)
        return get_order(db, principal.user_id, order_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.get(
    "/{order_id}/events",
    summary="Stream live order status updates (SSE)",
    description=(
        "Server-Sent Events stream emitting authoritative order status snapshots using "
        "Authorization: Bearer authentication (never query-string tokens). Ends cleanly once "
        "DELIVERED/CANCELLED or after a short serverless-safe cycle."
    ),
)
async def stream_order_events(
    order_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    # Verify ownership immediately before opening the event stream.
    try:
        initial = sync_order_simulation(db, principal.user_id, order_id)
    except CommerceError as exc:
        _raise_http(exc)

    async def event_generator():
        current = initial
        for tick in range(4):
            payload = current.model_dump(mode="json")
            yield f"event: status\ndata: {json.dumps(payload)}\n\n"
            if current.status.value in ("DELIVERED", "CANCELLED"):
                return
            if tick < 3:
                await asyncio.sleep(3)
                try:
                    current = sync_order_simulation(db, principal.user_id, order_id)
                except CommerceError as exc:
                    err_payload = {"code": exc.code, "message": exc.message}
                    yield f"event: error\ndata: {json.dumps(err_payload)}\n\n"
                    return

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/{order_id}/advance",
    response_model=OrderResponse,
    summary="Advance order lifecycle (deterministic simulator)",
    description=(
        "Step an order deterministically through: "
        "PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED."
    ),
)
def simulate_advance(
    order_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderResponse:
    try:
        return advance_order_status(db, principal.user_id, order_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.post(
    "/{order_id}/reorder",
    response_model=ReorderResponse,
    summary="Reorder a previous order (fully re-validated)",
    description=(
        "Adds items from an owned past order back into the cart through full availability, "
        "diet, allergen, and current-price validation. Reports any skipped items transparently."
    ),
)
def reorder(
    order_id: uuid.UUID,
    payload: ReorderRequest | None = None,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> ReorderResponse:
    try:
        resp = reorder_previous_order(
            db,
            principal.user_id,
            order_id,
            replace_cart=(payload.replace_cart if payload is not None else True),
        )
        track_event(
            db,
            event_name="reorder_attempted",
            user_id=principal.user_id,
            source="api",
            properties={
                "order_id": str(order_id),
                "restaurant_id": resp.restaurant_id,
                "added_count": resp.added_count,
                "skipped_count": len(resp.skipped_items),
            },
        )
        return resp
    except CommerceError as exc:
        track_event(
            db,
            event_name="reorder_attempted",
            user_id=principal.user_id,
            source="api",
            properties={
                "order_id": str(order_id),
                "added_count": 0,
                "skipped_count": 0,
                "blocked_reason": exc.code,
            },
        )
        _raise_http(exc)


@router.post(
    "/{order_id}/cancel",
    response_model=OrderResponse,
    summary="Cancel an order",
    description="Cancel an order while in PLACED, ACCEPTED, or PREPARING status.",
)
def cancel(
    order_id: uuid.UUID,
    payload: OrderCancelRequest = OrderCancelRequest(),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> OrderResponse:
    try:
        return cancel_order(db, principal.user_id, order_id, reason=payload.reason)
    except CommerceError as exc:
        _raise_http(exc)
