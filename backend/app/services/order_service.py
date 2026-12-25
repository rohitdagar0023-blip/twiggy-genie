"""Order preview, confirmation-gated placement, tracking, cancel, and deterministic simulator."""

from __future__ import annotations

from datetime import UTC, datetime
import uuid

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models import (
    CartItem,
    Order,
    OrderEvent,
    OrderItem,
    Restaurant,
)
from app.schemas.commerce import (
    EMPTY_ALLERGEN_NOTICE,
    OrderEventResponse,
    OrderItemResponse,
    OrderListResponse,
    OrderPreviewResponse,
    OrderResponse,
)
from app.schemas.common import OrderStatus
from app.services.budget_guard import (
    calculate_order_charges,
    enforce_budget_or_raise,
    evaluate_budget,
)
from app.services.cart_service import (
    _load_cart_with_items,
    serialize_cart,
    validate_dish_for_user,
)
from app.services.catalog_service import get_user_delivery_coords, get_user_profile_or_error
from app.services.confirmation_guard import (
    consume_confirmation_atomically,
    create_order_confirmation,
    validate_and_lock_confirmation,
)
from app.services.policy import CommerceError, evaluate_restaurant_availability

# Canonical deterministic lifecycle sequence.
ORDER_LIFECYCLE: tuple[str, ...] = (
    OrderStatus.PLACED.value,
    OrderStatus.ACCEPTED.value,
    OrderStatus.PREPARING.value,
    OrderStatus.OUT_FOR_DELIVERY.value,
    OrderStatus.DELIVERED.value,
)

NEXT_ORDER_STATUS: dict[str, str] = {
    OrderStatus.PLACED.value: OrderStatus.ACCEPTED.value,
    OrderStatus.ACCEPTED.value: OrderStatus.PREPARING.value,
    OrderStatus.PREPARING.value: OrderStatus.OUT_FOR_DELIVERY.value,
    OrderStatus.OUT_FOR_DELIVERY.value: OrderStatus.DELIVERED.value,
}

CANCELLABLE_STATUSES: frozenset[str] = frozenset(
    {
        OrderStatus.PLACED.value,
        OrderStatus.ACCEPTED.value,
        OrderStatus.PREPARING.value,
    }
)

def _utc_now() -> datetime:
    return datetime.now(UTC)


def _serialize_order(session: Session, order: Order) -> OrderResponse:
    restaurant = session.get(Restaurant, order.restaurant_id)
    return OrderResponse(
        id=order.id,
        restaurant_id=order.restaurant_id,
        restaurant_name=restaurant.name if restaurant else order.restaurant_id,
        status=OrderStatus(order.status),
        delivery_address_snapshot=order.delivery_address_snapshot,
        subtotal_amount=order.subtotal_amount,
        total_amount=order.total_amount,
        eta_minutes=order.eta_minutes,
        created_at=order.created_at,
        updated_at=order.updated_at,
        items=[
            OrderItemResponse(
                id=item.id,
                dish_id=item.dish_id,
                dish_name_snapshot=item.dish_name_snapshot,
                unit_price_snapshot=item.unit_price_snapshot,
                quantity=item.quantity,
                line_total=item.line_total,
            )
            for item in sorted(order.items, key=lambda x: x.created_at)
        ],
        events=[
            OrderEventResponse(
                id=ev.id,
                event_type=ev.event_type,
                from_status=ev.from_status,
                to_status=ev.to_status,
                metadata=dict(ev.event_metadata or {}),
                created_at=ev.created_at,
            )
            for ev in sorted(order.events, key=lambda x: x.created_at)
        ],
    )


def preview_order(
    session: Session,
    user_id: uuid.UUID,
    *,
    address_id: uuid.UUID | None = None,
    at_time: datetime | None = None,
) -> OrderPreviewResponse:
    """Validate cart, calculate authoritative charges & ETA, and issue a 5-min confirmation token."""
    profile = get_user_profile_or_error(session, user_id)
    cart = _load_cart_with_items(session, user_id)
    if cart is None or not cart.items or cart.restaurant_id is None:
        raise CommerceError("Cart is empty.", status_code=400, code="empty_cart")

    restaurant = cart.restaurant or session.get(Restaurant, cart.restaurant_id)
    if restaurant is None:
        raise CommerceError("Restaurant not found.", status_code=404, code="restaurant_not_found")

    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    if not avail.is_currently_open:
        raise CommerceError(
            f"Restaurant {restaurant.name} ({restaurant.id}) is not accepting orders ({avail.reason}).",
            status_code=400,
            code=avail.reason,
        )

    for ci in cart.items:
        validate_dish_for_user(ci.dish, restaurant, profile, at_time=at_time)

    address, _lat, _lng = get_user_delivery_coords(session, user_id, address_id=address_id)
    if address is None:
        raise CommerceError(
            "A delivery address is required before previewing or placing an order.",
            status_code=400,
            code="missing_address",
        )

    cart_view = serialize_cart(session, user_id, cart, at_time=at_time)
    warnings = list(cart_view.warnings)

    totals = calculate_order_charges(cart_view.subtotal_amount)
    budget_eval = evaluate_budget(totals.total_amount, profile.default_budget)
    if budget_eval.message:
        warnings.append(budget_eval.message)

    snapshot_items = [
        {
            "dish_id": item.dish_id,
            "dish_name": item.dish_name,
            "quantity": item.quantity,
            "unit_price": item.current_menu_price,
            "line_total": item.line_total,
        }
        for item in cart_view.items
    ]
    raw_token, confirmation = create_order_confirmation(
        session,
        user_id=user_id,
        cart_id=cart.id,
        cart_version=cart.version,
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        address_id=address.id,
        delivery_address=address.address_line,
        snapshot_items=snapshot_items,
        total_amount=totals.total_amount,
        requires_second_confirm=budget_eval.requires_second_confirm,
        now=at_time,
    )
    session.commit()

    has_empty_allergens = any(not item.allergens for item in cart_view.items)

    return OrderPreviewResponse(
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        delivery_address=address.address_line,
        address_id=address.id,
        cart_version=cart.version,
        items=cart_view.items,
        subtotal_amount=totals.subtotal_amount,
        delivery_fee=totals.delivery_fee,
        packaging_fee=totals.packaging_fee,
        tax_amount=totals.tax_amount,
        total_amount=totals.total_amount,
        distance_km=cart_view.distance_km,
        eta_minutes=cart_view.eta_minutes or 15,
        profile_budget=profile.default_budget,
        within_budget=budget_eval.within_budget,
        requires_budget_approval=budget_eval.requires_budget_approval,
        requires_second_confirm=budget_eval.requires_second_confirm,
        confirmations_required=budget_eval.confirmations_required,
        confirmation_token=raw_token,
        confirmation_expires_at=confirmation.expires_at,
        warnings=warnings,
        allergen_notice=EMPTY_ALLERGEN_NOTICE if has_empty_allergens else None,
    )


def place_order(
    session: Session,
    user_id: uuid.UUID,
    *,
    confirmation_token: str,
    confirmed: bool,
    second_confirmed: bool = False,
    budget_override_approved: bool = False,
    at_time: datetime | None = None,
) -> OrderResponse:
    """Atomically enforce confirmation, budget, availability, diet, and allergens before ordering."""
    profile = get_user_profile_or_error(session, user_id)
    cart = _load_cart_with_items(session, user_id)
    if cart is None or not cart.items or cart.restaurant_id is None:
        raise CommerceError("Cart is empty.", status_code=400, code="empty_cart")

    restaurant = cart.restaurant or session.get(Restaurant, cart.restaurant_id)
    if restaurant is None:
        raise CommerceError("Restaurant not found.", status_code=404, code="restaurant_not_found")

    # Recheck availability & diet/allergen safety at checkout time.
    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    if not avail.is_currently_open:
        raise CommerceError(
            f"Restaurant {restaurant.name} ({restaurant.id}) is not accepting orders ({avail.reason}).",
            status_code=400,
            code=avail.reason,
        )
    for ci in cart.items:
        validate_dish_for_user(ci.dish, restaurant, profile, at_time=at_time)

    # Recompute authoritative items and complete charges including configured fees/tax.
    current_items = [
        {
            "dish_id": ci.dish.id,
            "dish_name": ci.dish.name,
            "quantity": ci.quantity,
            "unit_price": ci.dish.price,
            "line_total": ci.dish.price * ci.quantity,
        }
        for ci in cart.items
    ]
    subtotal_amount = sum(int(item["line_total"]) for item in current_items)
    totals = calculate_order_charges(subtotal_amount)

    # Enforce budget rule (never silently override saved budget).
    enforce_budget_or_raise(
        totals.total_amount,
        profile.default_budget,
        budget_override_approved=budget_override_approved,
    )

    # Validate & lock confirmation token (user, cart version, address, total, 5-min expiry, double confirm).
    confirmation = validate_and_lock_confirmation(
        session,
        user_id=user_id,
        raw_token=confirmation_token,
        confirmed=confirmed,
        second_confirmed=second_confirmed,
        expected_restaurant_id=restaurant.id,
        expected_cart_version=cart.version,
        expected_items=current_items,
        expected_total_amount=totals.total_amount,
        now=at_time,
    )

    # Atomic conditional consumption guarantees single-use even under race conditions.
    consume_confirmation_atomically(session, confirmation, now=at_time)

    cart_view = serialize_cart(session, user_id, cart, at_time=at_time)
    eta_minutes = cart_view.eta_minutes or 15

    order = Order(
        id=uuid.uuid4(),
        user_id=user_id,
        restaurant_id=restaurant.id,
        address_id=confirmation.address_id,
        confirmation_id=confirmation.id,
        status=OrderStatus.PLACED.value,
        delivery_address_snapshot=confirmation.delivery_address_snapshot,
        subtotal_amount=totals.subtotal_amount,
        total_amount=totals.total_amount,
        eta_minutes=eta_minutes,
    )
    session.add(order)
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise CommerceError(
            "Duplicate order prevented: confirmation token already produced an order.",
            status_code=409,
            code="duplicate_order",
        ) from exc

    for ci in cart.items:
        session.add(
            OrderItem(
                id=uuid.uuid4(),
                order_id=order.id,
                dish_id=ci.dish.id,
                dish_name_snapshot=ci.dish.name,
                unit_price_snapshot=ci.dish.price,
                quantity=ci.quantity,
                line_total=ci.dish.price * ci.quantity,
            )
        )

    session.add(
        OrderEvent(
            id=uuid.uuid4(),
            order_id=order.id,
            event_type="ORDER_PLACED",
            from_status=None,
            to_status=OrderStatus.PLACED.value,
            actor_user_id=user_id,
            event_metadata={
                "subtotal_amount": totals.subtotal_amount,
                "delivery_fee": totals.delivery_fee,
                "packaging_fee": totals.packaging_fee,
                "tax_amount": totals.tax_amount,
                "total_amount": totals.total_amount,
                "eta_minutes": eta_minutes,
                "budget_override_approved": budget_override_approved,
            },
        )
    )

    session.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    cart.restaurant_id = None
    cart.version = int(cart.version or 1) + 1
    session.commit()

    return get_order(session, user_id, order.id)


def _load_order(session: Session, user_id: uuid.UUID, order_id: uuid.UUID) -> Order:
    order = session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.events))
        .where(Order.id == order_id, Order.user_id == user_id)
    )
    if order is None:
        raise CommerceError("Order not found.", status_code=404, code="order_not_found")
    return order


def list_orders(
    session: Session,
    user_id: uuid.UUID,
    *,
    limit: int = 20,
    offset: int = 0,
) -> OrderListResponse:
    orders = list(
        session.scalars(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.user_id == user_id)
            .order_by(Order.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )
    all_count = len(list(session.scalars(select(Order.id).where(Order.user_id == user_id))))
    return OrderListResponse(
        total=all_count,
        items=[_serialize_order(session, o) for o in orders],
    )


def get_order(
    session: Session,
    user_id: uuid.UUID,
    order_id: uuid.UUID,
) -> OrderResponse:
    order = _load_order(session, user_id, order_id)
    return _serialize_order(session, order)


def cancel_order(
    session: Session,
    user_id: uuid.UUID,
    order_id: uuid.UUID,
    *,
    reason: str | None = None,
) -> OrderResponse:
    order = _load_order(session, user_id, order_id)
    if order.status not in CANCELLABLE_STATUSES:
        raise CommerceError(
            f"Order in status {order.status} cannot be cancelled.",
            status_code=409,
            code="order_not_cancellable",
        )

    previous = order.status
    order.status = OrderStatus.CANCELLED.value
    session.add(
        OrderEvent(
            id=uuid.uuid4(),
            order_id=order.id,
            event_type="ORDER_CANCELLED",
            from_status=previous,
            to_status=OrderStatus.CANCELLED.value,
            actor_user_id=user_id,
            event_metadata={"reason": reason} if reason else {},
        )
    )
    session.commit()
    return get_order(session, user_id, order.id)


# ---------------------------------------------------------------------------
# Deterministic order lifecycle simulator
# ---------------------------------------------------------------------------


def compute_deterministic_status(
    created_at: datetime,
    eta_minutes: int,
    now: datetime | None = None,
) -> str:
    """Compute expected lifecycle stage purely from elapsed time and ETA (zero randomness).

    Stage thresholds as fraction of ETA:
    - [0%, 10%):  PLACED
    - [10%, 25%): ACCEPTED
    - [25%, 60%): PREPARING
    - [60%, 100%): OUT_FOR_DELIVERY
    - >= 100%:    DELIVERED
    """
    ref = now if now is not None else _utc_now()
    created = created_at if created_at.tzinfo is not None else created_at.replace(tzinfo=UTC)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=UTC)

    total_seconds = max(1, eta_minutes * 60)
    elapsed_ratio = max(0.0, (ref - created).total_seconds() / total_seconds)

    if elapsed_ratio >= 1.0:
        return OrderStatus.DELIVERED.value
    if elapsed_ratio >= 0.60:
        return OrderStatus.OUT_FOR_DELIVERY.value
    if elapsed_ratio >= 0.25:
        return OrderStatus.PREPARING.value
    if elapsed_ratio >= 0.10:
        return OrderStatus.ACCEPTED.value
    return OrderStatus.PLACED.value


def advance_order_status(
    session: Session,
    user_id: uuid.UUID,
    order_id: uuid.UUID,
) -> OrderResponse:
    """Deterministically advance an order by exactly one lifecycle step."""
    order = _load_order(session, user_id, order_id)
    if order.status == OrderStatus.CANCELLED.value:
        raise CommerceError(
            "Cancelled orders cannot advance.",
            status_code=409,
            code="order_cancelled",
        )
    if order.status == OrderStatus.DELIVERED.value:
        raise CommerceError(
            "Order is already DELIVERED.",
            status_code=409,
            code="order_already_delivered",
        )

    previous = order.status
    next_status = NEXT_ORDER_STATUS[previous]
    order.status = next_status
    session.add(
        OrderEvent(
            id=uuid.uuid4(),
            order_id=order.id,
            event_type="STATUS_ADVANCED",
            from_status=previous,
            to_status=next_status,
            actor_user_id=user_id,
            event_metadata={"simulator": "deterministic_step"},
        )
    )
    session.commit()
    return get_order(session, user_id, order.id)


def sync_order_simulation(
    session: Session,
    user_id: uuid.UUID,
    order_id: uuid.UUID,
    *,
    now: datetime | None = None,
) -> OrderResponse:
    """Fast-forward an active order deterministically to match elapsed time vs ETA."""
    order = _load_order(session, user_id, order_id)
    if order.status in (OrderStatus.CANCELLED.value, OrderStatus.DELIVERED.value):
        return _serialize_order(session, order)

    target = compute_deterministic_status(order.created_at, order.eta_minutes, now=now)
    current_idx = ORDER_LIFECYCLE.index(order.status)
    target_idx = ORDER_LIFECYCLE.index(target)

    while current_idx < target_idx:
        previous = ORDER_LIFECYCLE[current_idx]
        nxt = ORDER_LIFECYCLE[current_idx + 1]
        order.status = nxt
        session.add(
            OrderEvent(
                id=uuid.uuid4(),
                order_id=order.id,
                event_type="SIMULATED_STATUS_UPDATE",
                from_status=previous,
                to_status=nxt,
                actor_user_id=None,
                event_metadata={"simulator": "deterministic_time"},
            )
        )
        current_idx += 1

    if session.new or session.dirty:
        session.commit()
    return get_order(session, user_id, order.id)
