"""Privacy-safe, non-blocking product analytics service (zero PII or secrets)."""

from __future__ import annotations

from typing import Any
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.engagement import ProductEvent
from app.schemas.engagement import AnalyticsSummaryResponse

# Explicit deny-list for extra defense in depth on top of key allowlisting.
_FORBIDDEN_KEY_SUBSTRINGS = (
    "password",
    "token",
    "secret",
    "api_key",
    "apikey",
    "authorization",
    "confirmation_id",
    "confirmation_token",
    "email",
    "address",
    "phone",
)

_ALLOWED_PROPERTY_KEYS = frozenset(
    {
        "collection",
        "city",
        "cuisine",
        "dish_id",
        "combo_id",
        "restaurant_id",
        "order_id",
        "rank_position",
        "result_count",
        "price_inr",
        "combined_price",
        "total_amount",
        "eta_minutes",
        "remaining_budget_inr",
        "budget_cap_inr",
        "added_count",
        "skipped_count",
        "blocked_reason",
        "has_query",
        "starter_chip_id",
        "source",
        "quantity",
        "guard",
        "code",
    }
)


def sanitize_event_properties(raw: dict[str, Any] | None) -> dict[str, Any]:
    """Strip any forbidden/unknown keys and clamp strings so PII/secrets never enter DB."""
    if not raw or not isinstance(raw, dict):
        return {}
    clean: dict[str, Any] = {}
    for key, val in raw.items():
        k = str(key).strip().lower()
        if k not in _ALLOWED_PROPERTY_KEYS:
            continue
        if any(bad in k for bad in _FORBIDDEN_KEY_SUBSTRINGS):
            continue
        if isinstance(val, (bool, int, float)) or val is None:
            clean[k] = val
        elif isinstance(val, str):
            clean[k] = val[:80]
    return clean


def track_event(
    db: Session,
    *,
    event_name: str,
    user_id: uuid.UUID | None = None,
    source: str = "api",
    session_id: str | None = None,
    properties: dict[str, Any] | None = None,
) -> uuid.UUID | None:
    """Persist a sanitized analytics event best-effort (never breaks caller workflows)."""
    try:
        ev = ProductEvent(
            id=uuid.uuid4(),
            user_id=user_id,
            session_id=(session_id[:64] if session_id else None),
            event_name=event_name[:64],
            source=source[:24],
            properties=sanitize_event_properties(properties),
        )
        db.add(ev)
        db.commit()
        return ev.id
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return None


def get_user_analytics_summary(
    db: Session, user_id: uuid.UUID
) -> AnalyticsSummaryResponse:
    """Return event counts scoped strictly to the authenticated user."""
    rows = db.execute(
        select(ProductEvent.event_name, func.count(ProductEvent.id))
        .where(ProductEvent.user_id == user_id)
        .group_by(ProductEvent.event_name)
    ).all()
    counts = {str(name): int(cnt) for name, cnt in rows}
    return AnalyticsSummaryResponse(
        total_events=sum(counts.values()),
        counts_by_event=counts,
    )
