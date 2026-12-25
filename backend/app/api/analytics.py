"""Authenticated privacy-safe product analytics endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_principal
from app.database import get_db
from app.schemas.engagement import (
    AnalyticsSummaryResponse,
    TrackEventRequest,
    TrackEventResponse,
)
from app.services.analytics_service import get_user_analytics_summary, track_event
from app.services.auth_service import AuthenticatedPrincipal

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.post(
    "/events",
    response_model=TrackEventResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Record a privacy-safe product interaction event",
    description=(
        "Accepts allowlisted client UI events only. Unknown/forbidden property keys "
        "(tokens, passwords, emails, addresses, confirmation IDs) are stripped server-side."
    ),
)
def record_event(
    payload: TrackEventRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> TrackEventResponse:
    ev_id = track_event(
        db,
        event_name=payload.event_name,
        user_id=principal.user_id,
        source=payload.source,
        session_id=payload.session_id,
        properties=payload.properties,
    )
    return TrackEventResponse(ok=True, event_id=str(ev_id) if ev_id else None)


@router.get(
    "/summary",
    response_model=AnalyticsSummaryResponse,
    summary="Get event counts for the authenticated user",
)
def summary(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> AnalyticsSummaryResponse:
    return get_user_analytics_summary(db, principal.user_id)
