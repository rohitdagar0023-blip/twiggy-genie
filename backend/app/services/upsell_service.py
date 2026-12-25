"""Smart Combos (real sum prices, zero invented discounts), cart add-ons, and safe reorder."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Dish, Order, Restaurant
from app.schemas.commerce import DishResponse
from app.schemas.engagement import (
    CartSuggestionsResponse,
    RecommendedDishItem,
    ReorderResponse,
    SkippedReorderItem,
    SmartComboItem,
    SmartCombosResponse,
)
from app.services.allergen_guard import effective_excluded_allergens
from app.services.cart_service import _load_cart_with_items, add_item_to_cart, get_cart
from app.services.catalog_service import get_user_delivery_coords, get_user_profile_or_error
from app.services.diet_guard import check_diet_compliance
from app.services.policy import (
    CommerceError,
    estimate_eta_minutes,
    evaluate_restaurant_availability,
    haversine_km,
)
from app.services.recommendation_service import (
    base_dish_name,
    load_safe_open_dishes,
    _build_dish_response,
)


def build_smart_combos_from_dishes(
    eligible: list[tuple[Dish, Restaurant, DishResponse]],
    *,
    budget_cap: int | None,
    limit: int = 4,
) -> list[SmartComboItem]:
    """Pair real distinct dishes from the same open restaurant with exact summed price & ETA.

    Never invents discounts or modifies unit prices.
    """
    by_rest: dict[str, list[tuple[Dish, Restaurant, DishResponse]]] = defaultdict(list)
    for entry in eligible:
        by_rest[entry[1].id].append(entry)

    combos: list[SmartComboItem] = []
    for rest_id, entries in by_rest.items():
        # Deduplicate identical dish names inside the restaurant before pairing.
        seen_names: set[str] = set()
        unique_entries: list[tuple[Dish, Restaurant, DishResponse]] = []
        for dish, rest, resp in sorted(entries, key=lambda e: (-float(e[0].rating), e[0].price)):
            base = base_dish_name(dish.name)
            if base in seen_names:
                continue
            seen_names.add(base)
            unique_entries.append((dish, rest, resp))

        if len(unique_entries) < 2:
            continue

        # Pick highest-rated primary + most affordable distinct companion dish.
        primary_d, rest, primary_r = unique_entries[0]
        companions = sorted(unique_entries[1:], key=lambda e: (e[0].price, -float(e[0].rating)))
        comp_d, _, comp_r = companions[0]

        combined_price = int(primary_d.price) + int(comp_d.price)
        within_budget = (combined_price <= budget_cap) if budget_cap is not None else None
        if budget_cap is not None and combined_price > budget_cap:
            continue

        # Real ETA: kitchen prepares concurrently -> max(prep_minutes) + travel time.
        travel_min = 0
        if primary_r.eta_minutes is not None:
            travel_min = max(0, primary_r.eta_minutes - primary_d.prep_minutes)
        elif comp_r.eta_minutes is not None:
            travel_min = max(0, comp_r.eta_minutes - comp_d.prep_minutes)
        combined_eta = max(primary_d.prep_minutes, comp_d.prep_minutes) + travel_min

        reasons = [
            f"Real combined price ₹{combined_price}",
            f"{combined_eta} min est. ETA",
            f"Same restaurant ({rest.name})",
        ]
        if within_budget is True and budget_cap is not None:
            reasons.append(f"Fits ₹{budget_cap} budget")

        combos.append(
            SmartComboItem(
                combo_id=f"{rest_id}:{primary_d.id}+{comp_d.id}",
                restaurant_id=rest.id,
                restaurant_name=rest.name,
                cuisine=rest.cuisine,
                city=rest.city,
                items=[primary_r, comp_r],
                combined_price=combined_price,
                eta_minutes=combined_eta,
                within_budget=within_budget,
                reasons=reasons,
            )
        )

    combos.sort(
        key=lambda c: (
            -(sum(i.rating for i in c.items) / len(c.items)),
            c.eta_minutes,
            c.combined_price,
        )
    )
    return combos[:limit]


def get_smart_combos(
    db: Session,
    user_id: uuid.UUID,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    max_budget: int | None = None,
    limit: int = 4,
    at_time: datetime | None = None,
) -> SmartCombosResponse:
    """Return real same-restaurant dish combinations respecting diet, allergens, open status & budget."""
    target_city, diet, excluded_allergens, user_budget, eligible = load_safe_open_dishes(
        db,
        user_id,
        city=city,
        cuisine=cuisine,
        at_time=at_time,
    )
    effective_budget = max_budget if max_budget is not None else user_budget
    combos = build_smart_combos_from_dishes(
        eligible,
        budget_cap=effective_budget,
        limit=max(1, min(8, limit)),
    )
    return SmartCombosResponse(
        city=target_city,
        applied_diet=diet,
        enforced_excluded_allergens=excluded_allergens,
        budget_cap_inr=effective_budget,
        total=len(combos),
        items=combos,
    )


def get_cart_suggestions(
    db: Session,
    user_id: uuid.UUID,
    *,
    limit: int = 3,
    at_time: datetime | None = None,
) -> CartSuggestionsResponse:
    """Recommend optional safe add-ons from the active cart's restaurant (never auto-added)."""
    profile = get_user_profile_or_error(db, user_id)
    cart = _load_cart_with_items(db, user_id)
    if cart is None or not cart.items or not cart.restaurant_id:
        return CartSuggestionsResponse(total=0, items=[])

    restaurant = db.get(Restaurant, cart.restaurant_id)
    if restaurant is None:
        return CartSuggestionsResponse(total=0, items=[])

    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    if not avail.is_currently_open:
        return CartSuggestionsResponse(
            restaurant_id=restaurant.id,
            restaurant_name=restaurant.name,
            total=0,
            items=[],
        )

    cart_subtotal = sum(int(ci.unit_price_snapshot) * int(ci.quantity) for ci in cart.items)
    budget_remaining = (
        max(0, profile.default_budget - cart_subtotal)
        if profile.default_budget is not None
        else None
    )
    in_cart_ids = {ci.dish_id for ci in cart.items}
    in_cart_bases = {base_dish_name(ci.dish.name) for ci in cart.items if ci.dish is not None}

    excluded_set = set(effective_excluded_allergens(profile.allergens, None))
    _, user_lat, user_lng = get_user_delivery_coords(db, user_id)

    dishes = db.scalars(
        select(Dish)
        .options(selectinload(Dish.allergen_rows))
        .where(Dish.restaurant_id == restaurant.id)
    ).all()

    candidates: list[RecommendedDishItem] = []
    seen_base: set[str] = set()
    for dish in sorted(dishes, key=lambda d: (d.price, -float(d.rating))):
        if dish.id in in_cart_ids:
            continue
        base = base_dish_name(dish.name)
        if base in in_cart_bases or base in seen_base:
            continue
        if not check_diet_compliance(dish.veg_type, dish.jain_friendly, profile.diet).allowed:
            continue
        if excluded_set.intersection({a.lower() for a in dish.allergens}):
            continue
        if budget_remaining is not None and dish.price > budget_remaining:
            continue

        seen_base.add(base)
        resp = _build_dish_response(dish, restaurant, user_lat, user_lng, at_time=at_time)
        reasons = [f"₹{dish.price} add-on", f"Same restaurant"]
        if dish.rating >= 4.0:
            reasons.append(f"Rated {dish.rating:.1f}/5")
        if budget_remaining is not None:
            reasons.append(f"Fits ₹{budget_remaining} remaining")
        if not resp.allergens:
            reasons.append("No listed allergens")

        score = round(
            min(1.0, max(0.0, 0.5 * (float(dish.rating) / 5.0) + 0.5 * max(0.0, 1.0 - dish.price / 450.0))),
            4,
        )
        candidates.append(RecommendedDishItem(dish=resp, score=score, reasons=reasons[:4]))
        if len(candidates) >= max(1, min(6, limit)):
            break

    return CartSuggestionsResponse(
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        budget_remaining_inr=budget_remaining,
        total=len(candidates),
        items=candidates,
    )


def reorder_previous_order(
    db: Session,
    user_id: uuid.UUID,
    order_id: uuid.UUID,
    *,
    replace_cart: bool = True,
    at_time: datetime | None = None,
) -> ReorderResponse:
    """Re-add items from an owned past order through full safety validation (never bypasses guards)."""
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.restaurant))
        .where(Order.id == order_id, Order.user_id == user_id)
    )
    if order is None:
        raise CommerceError("Order not found.", status_code=404, code="order_not_found")

    restaurant = order.restaurant
    if restaurant is None:
        raise CommerceError("Restaurant no longer exists.", status_code=404, code="restaurant_not_found")

    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    if not avail.is_currently_open:
        raise CommerceError(
            f"{restaurant.name} is currently closed ({avail.reason}). Cannot reorder right now.",
            status_code=409,
            code="restaurant_closed",
        )

    added_count = 0
    skipped: list[SkippedReorderItem] = []

    for idx, item in enumerate(order.items):
        try:
            add_item_to_cart(
                db,
                user_id,
                item.dish_id,
                item.quantity,
                replace_cart=(replace_cart and added_count == 0),
                at_time=at_time,
            )
            added_count += 1
        except CommerceError as exc:
            skipped.append(
                SkippedReorderItem(
                    dish_id=item.dish_id,
                    dish_name=item.dish_name_snapshot,
                    reason=exc.message,
                )
            )

    if added_count == 0:
        detail = skipped[0].reason if skipped else "No orderable items found."
        raise CommerceError(
            f"Could not reorder any items from {restaurant.name}: {detail}",
            status_code=400,
            code="reorder_blocked",
        )

    return ReorderResponse(
        order_id=str(order.id),
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        added_count=added_count,
        skipped_items=skipped,
        cart=get_cart(db, user_id),
    )
