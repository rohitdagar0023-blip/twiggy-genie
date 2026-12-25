"""Independent single-use order confirmation guard.

Enforces:
- Cryptographically random single-use confirmation IDs (`secrets.token_urlsafe(32)`).
- Only SHA-256 hashes are stored in PostgreSQL `order_confirmations.token_hash`.
- Bound to user_id, cart version + canonical hash, delivery address, and final total.
- Expires after 5 minutes (configurable via `CONFIRMATION_TTL_MINUTES`).
- Immediately invalidated whenever the cart mutates.
- Rejects expired, reused, or cross-user confirmation IDs.
- Atomic conditional UPDATE prevents duplicate orders under concurrent requests.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import hashlib
import json
import secrets
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import OrderConfirmation
from app.services.policy import CommerceError


def hash_confirmation_id(raw_token: str) -> str:
    """Return the SHA-256 hex digest of a confirmation ID (never store plaintext)."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def compute_cart_binding_hash(
    *,
    user_id: uuid.UUID,
    restaurant_id: str,
    cart_version: int,
    delivery_address: str,
    total_amount: int,
    items: list[dict[str, object]],
) -> str:
    """Compute canonical SHA-256 hash binding confirmation to user, cart version, address, and total."""
    canonical = json.dumps(
        {
            "user_id": str(user_id),
            "restaurant_id": restaurant_id,
            "cart_version": int(cart_version),
            "delivery_address": delivery_address,
            "total_amount": int(total_amount),
            "items": sorted(items, key=lambda x: str(x["dish_id"])),
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def invalidate_cart_confirmations(
    session: Session,
    cart_id: uuid.UUID,
    *,
    now: datetime | None = None,
) -> int:
    """Invalidate all unused confirmations for a cart whenever its contents change."""
    ts = now if now is not None else datetime.now(UTC)
    result = session.execute(
        update(OrderConfirmation)
        .where(
            OrderConfirmation.cart_id == cart_id,
            OrderConfirmation.used_at.is_(None),
        )
        .values(used_at=ts)
    )
    return int(result.rowcount or 0)


def create_order_confirmation(
    session: Session,
    *,
    user_id: uuid.UUID,
    cart_id: uuid.UUID,
    cart_version: int,
    restaurant_id: str,
    restaurant_name: str,
    address_id: uuid.UUID | None,
    delivery_address: str,
    snapshot_items: list[dict[str, object]],
    total_amount: int,
    requires_second_confirm: bool,
    now: datetime | None = None,
) -> tuple[str, OrderConfirmation]:
    """Invalidate prior unused tokens for this cart and issue a new 5-minute single-use token."""
    ts = now if now is not None else datetime.now(UTC)
    ttl_minutes = get_settings().confirmation_ttl_minutes
    expires_at = ts + timedelta(minutes=ttl_minutes)

    cart_hash = compute_cart_binding_hash(
        user_id=user_id,
        restaurant_id=restaurant_id,
        cart_version=cart_version,
        delivery_address=delivery_address,
        total_amount=total_amount,
        items=snapshot_items,
    )

    raw_token = secrets.token_urlsafe(32)
    confirmation = OrderConfirmation(
        id=uuid.uuid4(),
        token_hash=hash_confirmation_id(raw_token),
        user_id=user_id,
        cart_id=cart_id,
        address_id=address_id,
        delivery_address_snapshot=delivery_address,
        cart_snapshot={
            "restaurant_id": restaurant_id,
            "restaurant_name": restaurant_name,
            "cart_version": cart_version,
            "items": snapshot_items,
            "total_amount": total_amount,
        },
        cart_hash=cart_hash,
        total_amount=total_amount,
        requires_second_confirm=requires_second_confirm,
        expires_at=expires_at,
        created_at=ts,
    )
    session.add(confirmation)
    session.flush()
    return raw_token, confirmation


def validate_and_lock_confirmation(
    session: Session,
    *,
    user_id: uuid.UUID,
    raw_token: str,
    confirmed: bool,
    second_confirmed: bool,
    expected_restaurant_id: str,
    expected_cart_version: int,
    expected_items: list[dict[str, object]],
    expected_total_amount: int,
    now: datetime | None = None,
) -> OrderConfirmation:
    """Validate ownership, expiry, single-use status, cart binding, and double confirmation."""
    if not confirmed:
        raise CommerceError(
            "Explicit user confirmation is required before placing an order.",
            status_code=400,
            code="confirmation_required",
        )

    ts = now if now is not None else datetime.now(UTC)
    digest = hash_confirmation_id(raw_token)

    stmt = select(OrderConfirmation).where(
        OrderConfirmation.token_hash == digest,
        OrderConfirmation.user_id == user_id,
    )
    # Row-level lock on PostgreSQL to serialize concurrent placement attempts.
    if session.bind is not None and session.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()

    confirmation = session.scalar(stmt)
    if confirmation is None:
        # Generic error avoids leaking whether a token belongs to another user.
        raise CommerceError(
            "Invalid confirmation token.",
            status_code=400,
            code="invalid_confirmation_token",
        )

    if confirmation.used_at is not None:
        raise CommerceError(
            "Confirmation token has already been used or invalidated.",
            status_code=409,
            code="confirmation_token_used",
        )

    expires_at = confirmation.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= ts:
        raise CommerceError(
            "Confirmation token has expired (5-minute limit). Please preview the order again.",
            status_code=409,
            code="confirmation_token_expired",
        )

    current_hash = compute_cart_binding_hash(
        user_id=user_id,
        restaurant_id=expected_restaurant_id,
        cart_version=expected_cart_version,
        delivery_address=confirmation.delivery_address_snapshot,
        total_amount=expected_total_amount,
        items=expected_items,
    )
    if current_hash != confirmation.cart_hash:
        raise CommerceError(
            "Cart, version, delivery address, or final total changed since preview. Please preview again.",
            status_code=409,
            code="cart_changed",
        )

    if confirmation.first_confirmed_at is None:
        confirmation.first_confirmed_at = ts

    if confirmation.requires_second_confirm and not second_confirmed:
        session.commit()
        raise CommerceError(
            f"Order total ₹{confirmation.total_amount} exceeds the high-value threshold "
            "and requires an additional explicit confirmation.",
            status_code=409,
            code="second_confirmation_required",
        )

    if confirmation.requires_second_confirm:
        confirmation.second_confirmed_at = ts

    return confirmation


def consume_confirmation_atomically(
    session: Session,
    confirmation: OrderConfirmation,
    *,
    now: datetime | None = None,
) -> None:
    """Atomically mark confirmation used so concurrent requests can never create duplicate orders."""
    ts = now if now is not None else datetime.now(UTC)
    result = session.execute(
        update(OrderConfirmation)
        .where(
            OrderConfirmation.id == confirmation.id,
            OrderConfirmation.used_at.is_(None),
            OrderConfirmation.expires_at > ts,
        )
        .values(used_at=ts)
    )
    if (result.rowcount or 0) != 1:
        session.rollback()
        raise CommerceError(
            "Confirmation token was already consumed or expired.",
            status_code=409,
            code="confirmation_token_used",
        )
