"""Reusable shopping cart service enforcing open hours, diet, allergens, and price snapshots."""

from __future__ import annotations

from datetime import datetime
import uuid

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.models import Cart, CartItem, Dish, Restaurant, UserProfile
from app.schemas.commerce import EMPTY_ALLERGEN_NOTICE, CartItemResponse, CartResponse
from app.schemas.common import VegType
from app.services.allergen_guard import enforce_allergens_or_raise, get_allergen_notice
from app.services.catalog_service import get_user_delivery_coords, get_user_profile_or_error
from app.services.confirmation_guard import invalidate_cart_confirmations
from app.services.diet_guard import enforce_diet_or_raise
from app.services.policy import (
    CommerceError,
    estimate_eta_minutes,
    evaluate_restaurant_availability,
    haversine_km,
)


def validate_dish_for_user(
    dish: Dish,
    restaurant: Restaurant,
    profile: UserProfile,
    at_time: datetime | None = None,
) -> None:
    """Hard-block ordering from closed restaurants or dishes violating profile diet/allergens."""
    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    if not avail.is_currently_open:
        raise CommerceError(
            f"Restaurant {restaurant.name} ({restaurant.id}) is not accepting orders ({avail.reason}).",
            status_code=400,
            code=avail.reason,
        )

    enforce_diet_or_raise(dish.id, dish.name, dish.veg_type, dish.jain_friendly, profile.diet)
    dish_allergens = [row.allergen for row in dish.allergen_rows]
    enforce_allergens_or_raise(dish.id, dish.name, dish_allergens, profile.allergens)


def _load_cart_with_items(session: Session, user_id: uuid.UUID) -> Cart | None:
    return session.scalar(
        select(Cart)
        .options(
            selectinload(Cart.items).selectinload(CartItem.dish).selectinload(Dish.allergen_rows),
            selectinload(Cart.restaurant),
        )
        .where(Cart.user_id == user_id)
    )


def serialize_cart(
    session: Session,
    user_id: uuid.UUID,
    cart: Cart | None,
    at_time: datetime | None = None,
) -> CartResponse:
    if cart is None or not cart.items:
        return CartResponse(
            cart_id=cart.id if cart else None,
            cart_version=cart.version if cart else 1,
            items=[],
            item_count=0,
            subtotal_amount=0,
        )

    restaurant = cart.restaurant or session.get(Restaurant, cart.restaurant_id)
    warnings: list[str] = []
    avail = (
        evaluate_restaurant_availability(restaurant, at_time=at_time)
        if restaurant is not None
        else None
    )
    if avail is not None and not avail.is_currently_open:
        warnings.append(
            f"Restaurant {restaurant.name} is currently unavailable ({avail.reason})."
        )

    _, user_lat, user_lng = get_user_delivery_coords(session, user_id)
    distance_km = (
        haversine_km(restaurant.lat, restaurant.lng, user_lat, user_lng)
        if restaurant is not None and user_lat is not None and user_lng is not None
        else None
    )

    serialized_items: list[CartItemResponse] = []
    subtotal = 0
    max_prep = 0
    total_qty = 0
    has_empty_allergens = False

    for ci in sorted(cart.items, key=lambda x: x.created_at):
        dish = ci.dish
        allergens = sorted(row.allergen for row in dish.allergen_rows)
        if not allergens:
            has_empty_allergens = True
        price_changed = dish.price != ci.unit_price_snapshot
        if price_changed:
            warnings.append(
                f"Menu price for {dish.name} changed from ₹{ci.unit_price_snapshot} to ₹{dish.price}."
            )
        line_total = dish.price * ci.quantity
        subtotal += line_total
        total_qty += ci.quantity
        max_prep = max(max_prep, dish.prep_minutes)

        serialized_items.append(
            CartItemResponse(
                id=ci.id,
                dish_id=dish.id,
                dish_name=dish.name,
                veg_type=VegType(dish.veg_type),
                jain_friendly=dish.jain_friendly,
                spice_level=dish.spice_level,
                allergens=allergens,
                allergen_notice=EMPTY_ALLERGEN_NOTICE if not allergens else None,
                quantity=ci.quantity,
                unit_price_snapshot=ci.unit_price_snapshot,
                current_menu_price=dish.price,
                price_changed=price_changed,
                line_total=line_total,
                prep_minutes=dish.prep_minutes,
            )
        )

    if has_empty_allergens:
        warnings.append(EMPTY_ALLERGEN_NOTICE)

    eta_minutes = estimate_eta_minutes(max_prep, distance_km) if max_prep > 0 else None

    return CartResponse(
        cart_id=cart.id,
        cart_version=cart.version,
        restaurant_id=cart.restaurant_id,
        restaurant_name=restaurant.name if restaurant else None,
        restaurant_is_currently_open=avail.is_currently_open if avail else None,
        items=serialized_items,
        item_count=total_qty,
        subtotal_amount=subtotal,
        distance_km=distance_km,
        eta_minutes=eta_minutes,
        warnings=warnings,
    )


def get_cart(
    session: Session,
    user_id: uuid.UUID,
    *,
    at_time: datetime | None = None,
) -> CartResponse:
    """Return the authenticated user's cart."""
    cart = _load_cart_with_items(session, user_id)
    return serialize_cart(session, user_id, cart, at_time=at_time)


def add_item_to_cart(
    session: Session,
    user_id: uuid.UUID,
    dish_id: str,
    quantity: int,
    *,
    replace_cart: bool = False,
    at_time: datetime | None = None,
) -> CartResponse:
    """Add a dish to the user's cart after validating availability, diet, and allergens."""
    if quantity < 1 or quantity > 50:
        raise CommerceError("Quantity must be between 1 and 50.", status_code=400, code="invalid_quantity")

    profile = get_user_profile_or_error(session, user_id)
    dish = session.scalar(
        select(Dish)
        .options(selectinload(Dish.allergen_rows), selectinload(Dish.restaurant))
        .where(Dish.id == dish_id.strip())
    )
    if dish is None:
        raise CommerceError(f"Dish {dish_id!r} not found.", status_code=404, code="dish_not_found")

    restaurant = dish.restaurant
    validate_dish_for_user(dish, restaurant, profile, at_time=at_time)

    cart = _load_cart_with_items(session, user_id)
    if cart is None:
        cart = Cart(id=uuid.uuid4(), user_id=user_id, restaurant_id=restaurant.id)
        session.add(cart)
        session.flush()
    elif cart.restaurant_id is not None and cart.restaurant_id != restaurant.id:
        if not replace_cart:
            raise CommerceError(
                f"Your cart already has items from restaurant {cart.restaurant_id}. "
                "Set replace_cart=true to start a new cart.",
                status_code=409,
                code="different_restaurant",
            )
        session.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
        cart.restaurant_id = restaurant.id
        session.flush()
    elif cart.restaurant_id is None:
        cart.restaurant_id = restaurant.id

    existing_item = session.scalar(
        select(CartItem).where(CartItem.cart_id == cart.id, CartItem.dish_id == dish.id)
    )
    if existing_item is not None:
        new_qty = existing_item.quantity + quantity
        if new_qty > 50:
            raise CommerceError(
                "Total quantity per dish cannot exceed 50.",
                status_code=400,
                code="quantity_limit_exceeded",
            )
        existing_item.quantity = new_qty
        # Preserve original add-time unit_price_snapshot unless explicitly re-added from empty.
    else:
        session.add(
            CartItem(
                id=uuid.uuid4(),
                cart_id=cart.id,
                dish_id=dish.id,
                quantity=quantity,
                unit_price_snapshot=dish.price,
            )
        )

    # Every cart mutation bumps cart.version and invalidates outstanding confirmations.
    cart.version = int(cart.version or 1) + 1
    invalidate_cart_confirmations(session, cart.id)

    session.commit()
    refreshed = _load_cart_with_items(session, user_id)
    return serialize_cart(session, user_id, refreshed, at_time=at_time)


def update_cart_item_quantity(
    session: Session,
    user_id: uuid.UUID,
    item_id: uuid.UUID,
    quantity: int,
    *,
    at_time: datetime | None = None,
) -> CartResponse:
    """Update quantity of a cart item (quantity=0 removes the item)."""
    if quantity < 0 or quantity > 50:
        raise CommerceError("Quantity must be between 0 and 50.", status_code=400, code="invalid_quantity")

    cart = _load_cart_with_items(session, user_id)
    if cart is None:
        raise CommerceError("Cart item not found.", status_code=404, code="cart_item_not_found")

    item = next((ci for ci in cart.items if ci.id == item_id), None)
    if item is None:
        raise CommerceError("Cart item not found.", status_code=404, code="cart_item_not_found")

    if quantity == 0:
        session.delete(item)
        session.flush()
        remaining = session.scalar(
            select(CartItem.id).where(CartItem.cart_id == cart.id).limit(1)
        )
        if remaining is None:
            cart.restaurant_id = None
    else:
        profile = get_user_profile_or_error(session, user_id)
        restaurant = cart.restaurant or session.get(Restaurant, cart.restaurant_id)
        if restaurant is not None:
            validate_dish_for_user(item.dish, restaurant, profile, at_time=at_time)
        item.quantity = quantity

    # Every cart mutation bumps cart.version and invalidates outstanding confirmations.
    cart.version = int(cart.version or 1) + 1
    invalidate_cart_confirmations(session, cart.id)

    session.commit()
    refreshed = _load_cart_with_items(session, user_id)
    return serialize_cart(session, user_id, refreshed, at_time=at_time)


def remove_cart_item(
    session: Session,
    user_id: uuid.UUID,
    item_id: uuid.UUID,
    *,
    at_time: datetime | None = None,
) -> CartResponse:
    """Remove an item strictly from the authenticated user's cart."""
    return update_cart_item_quantity(session, user_id, item_id, 0, at_time=at_time)
