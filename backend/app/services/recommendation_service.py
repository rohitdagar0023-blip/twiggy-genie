"""Two-stage discovery & recommendation service (hard filters -> deterministic ranking)."""

from __future__ import annotations

from collections import Counter
from datetime import datetime
import re
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Dish, Order, Restaurant
from app.schemas.commerce import DishResponse
from app.schemas.engagement import (
    RecommendationCollection,
    RecommendationsResponse,
    RecommendedDishItem,
)
from app.services.allergen_guard import effective_excluded_allergens
from app.services.catalog_service import (
    _build_dish_response,
    _build_restaurant_summary,
    get_user_delivery_coords,
    get_user_profile_or_error,
)
from app.services.diet_guard import check_diet_compliance
from app.services.policy import evaluate_restaurant_availability

_VARIANT_SUFFIX_RE = re.compile(r"\s*\((regular|large|combo|special)\)\s*$", re.IGNORECASE)


def base_dish_name(name: str) -> str:
    """Normalize dish names to deduplicate identical variants inside a restaurant."""
    return _VARIANT_SUFFIX_RE.sub("", name.strip().lower()).strip()


def load_user_order_affinities(
    db: Session, user_id: uuid.UUID
) -> tuple[Counter[str], Counter[str]]:
    """Return (cuisine_counts, restaurant_id_counts) from the user's own past orders."""
    rows = db.execute(
        select(Order.restaurant_id, Restaurant.cuisine)
        .join(Restaurant, Restaurant.id == Order.restaurant_id)
        .where(Order.user_id == user_id)
    ).all()
    rest_counts: Counter[str] = Counter()
    cuisine_counts: Counter[str] = Counter()
    for rest_id, cuisine in rows:
        rest_counts[str(rest_id)] += 1
        if cuisine:
            cuisine_counts[str(cuisine)] += 1
    return cuisine_counts, rest_counts


def load_safe_open_dishes(
    db: Session,
    user_id: uuid.UUID,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = None,
    jain_only: bool = False,
    at_time: datetime | None = None,
) -> tuple[str, str, list[str], int | None, list[tuple[Dish, Restaurant, DishResponse]]]:
    """Stage 1: apply ALL hard safety & availability filters strictly from user profile."""
    profile = get_user_profile_or_error(db, user_id)
    target_city = (city or profile.city).strip()
    excluded_allergens = effective_excluded_allergens(profile.allergens, None)
    excluded_set = set(excluded_allergens)
    _, user_lat, user_lng = get_user_delivery_coords(db, user_id)

    stmt = (
        select(Dish, Restaurant)
        .join(Restaurant, Restaurant.id == Dish.restaurant_id)
        .options(selectinload(Dish.allergen_rows))
        .where(Restaurant.city == target_city)
    )
    if cuisine and cuisine.strip():
        stmt = stmt.where(Restaurant.cuisine == cuisine.strip())
    if max_price is not None:
        stmt = stmt.where(Dish.price <= max_price)
    if jain_only:
        stmt = stmt.where(Dish.veg_type == "veg", Dish.jain_friendly.is_(True))

    rows = db.execute(stmt).all()

    eligible: list[tuple[Dish, Restaurant, DishResponse]] = []
    for dish, restaurant in rows:
        # Hard filter: currently open restaurant (is_open + IST open_hours incl. overnight).
        avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
        if not avail.is_currently_open:
            continue
        # Hard filter: saved user diet.
        if not check_diet_compliance(dish.veg_type, dish.jain_friendly, profile.diet).allowed:
            continue
        # Hard filter: zero intersection with blocked allergens.
        dish_allergen_set = {a.lower() for a in dish.allergens}
        if excluded_set.intersection(dish_allergen_set):
            continue
        # Hard filter: never exceed explicit max_price (defense-in-depth).
        if max_price is not None and dish.price > max_price:
            continue
        resp = _build_dish_response(dish, restaurant, user_lat, user_lng, at_time=at_time)
        eligible.append((dish, restaurant, resp))

    return (
        target_city,
        profile.diet,
        excluded_allergens,
        profile.default_budget,
        eligible,
    )


def score_and_select_recommendations(
    eligible: list[tuple[Dish, Restaurant, DishResponse]],
    *,
    collection: RecommendationCollection,
    user_budget: int | None,
    budget_cap: int | None,
    cuisine_affinities: Counter[str],
    restaurant_affinities: Counter[str],
    limit: int = 6,
) -> list[RecommendedDishItem]:
    """Stage 2: deterministic weighted scoring + diversity selection + grounded reasons."""
    # Deduplicate identical dish names inside the same restaurant.
    seen_rest_name: set[tuple[str, str]] = set()
    deduped: list[tuple[Dish, Restaurant, DishResponse]] = []
    for dish, rest, resp in eligible:
        key = (rest.id, dish.name.strip().lower())
        if key in seen_rest_name:
            continue
        seen_rest_name.add(key)
        deduped.append((dish, rest, resp))

    max_cuisine_hits = max(cuisine_affinities.values(), default=0)
    max_rest_hits = max(restaurant_affinities.values(), default=0)
    ref_budget = budget_cap or user_budget or 500

    scored: list[tuple[float, Dish, Restaurant, DishResponse]] = []
    for dish, rest, resp in deduped:
        eta = resp.eta_minutes if resp.eta_minutes is not None else dish.prep_minutes + 10
        rating_norm = min(1.0, max(0.0, (float(dish.rating) * 0.7 + float(rest.rating) * 0.3) / 5.0))
        eta_norm = max(0.0, min(1.0, 1.0 - (eta / 65.0)))
        price_norm = max(0.0, min(1.0, 1.0 - (dish.price / max(1, ref_budget * 1.2))))

        pref_score = 0.0
        if max_cuisine_hits > 0:
            pref_score += 0.55 * (cuisine_affinities.get(rest.cuisine, 0) / max_cuisine_hits)
        if max_rest_hits > 0:
            pref_score += 0.45 * (restaurant_affinities.get(rest.id, 0) / max_rest_hits)
        if dish.jain_friendly and collection == "jain":
            pref_score = 1.0

        if collection == "quick_bites":
            total_score = 0.65 * eta_norm + 0.25 * rating_norm + 0.10 * price_norm
        elif collection == "budget":
            total_score = 0.55 * price_norm + 0.30 * rating_norm + 0.15 * eta_norm
        elif collection == "jain":
            total_score = 0.45 * rating_norm + 0.25 * eta_norm + 0.20 * price_norm + 0.10 * pref_score
        elif collection == "popular":
            total_score = 0.75 * rating_norm + 0.15 * eta_norm + 0.10 * price_norm
        else:  # smart
            total_score = (
                0.30 * rating_norm
                + 0.25 * pref_score
                + 0.20 * eta_norm
                + 0.15 * price_norm
                + 0.10 * (1.0 if (user_budget is None or dish.price <= user_budget) else 0.0)
            )

        scored.append((round(min(1.0, max(0.0, total_score)), 4), dish, rest, resp))

    scored.sort(key=lambda t: (-t[0], t[3].eta_minutes or 999, t[3].price, -t[3].rating))

    # Diversity pass: prefer distinct base dish names across distinct restaurants.
    picked: list[tuple[float, Dish, Restaurant, DishResponse]] = []
    used_base: set[str] = set()
    used_rests: set[str] = set()

    for pass_idx in (0, 1, 2):
        for entry in scored:
            if len(picked) >= limit:
                break
            _, dish, rest, _ = entry
            if any(p[1].id == dish.id for p in picked):
                continue
            base = base_dish_name(dish.name)
            if pass_idx == 0 and (base in used_base or rest.id in used_rests):
                continue
            if pass_idx == 1 and base in used_base:
                continue
            used_base.add(base)
            used_rests.add(rest.id)
            picked.append(entry)

    items: list[RecommendedDishItem] = []
    for score, dish, rest, resp in picked:
        reasons: list[str] = []
        if collection == "quick_bites":
            reasons.append(
                f"{resp.eta_minutes} min ETA"
                if resp.eta_minutes is not None
                else f"{dish.prep_minutes} min prep"
            )
        if dish.rating >= 4.2:
            reasons.append(f"Rated {dish.rating:.1f}/5")
        if collection == "smart" and (
            cuisine_affinities.get(rest.cuisine, 0) > 0 or restaurant_affinities.get(rest.id, 0) > 0
        ):
            reasons.append(f"Matches your {rest.cuisine} history")
        if collection == "budget":
            reasons.append(f"₹{dish.price}")
        elif user_budget is not None and dish.price <= user_budget:
            reasons.append(f"Within ₹{user_budget} budget")
        if dish.jain_friendly and dish.veg_type == "veg":
            reasons.append("Jain-friendly")
        if resp.eta_minutes is not None and resp.eta_minutes <= 30 and collection != "quick_bites":
            reasons.append(f"{resp.eta_minutes} min ETA")
        if not resp.allergens:
            reasons.append("No listed allergens")
        else:
            reasons.append(f"Lists: {', '.join(resp.allergens)}")

        items.append(RecommendedDishItem(dish=resp, score=score, reasons=reasons[:4]))
    return items


def get_recommendations(
    db: Session,
    user_id: uuid.UUID,
    *,
    collection: RecommendationCollection = "smart",
    city: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = None,
    limit: int = 6,
    at_time: datetime | None = None,
) -> RecommendationsResponse:
    """Return personalized, hard-filtered recommendations for any home discovery rail."""
    profile = get_user_profile_or_error(db, user_id)

    effective_budget_cap = max_price
    if collection == "budget" and effective_budget_cap is None:
        if profile.default_budget and profile.default_budget > 0:
            effective_budget_cap = min(250, max(150, round(profile.default_budget * 0.55)))
        else:
            effective_budget_cap = 200
    elif collection == "smart" and effective_budget_cap is None and profile.default_budget:
        effective_budget_cap = profile.default_budget

    target_city, diet, excluded_allergens, user_budget, eligible = load_safe_open_dishes(
        db,
        user_id,
        city=city,
        cuisine=cuisine,
        max_price=effective_budget_cap,
        jain_only=(collection == "jain"),
        at_time=at_time,
    )
    cuisine_aff, rest_aff = load_user_order_affinities(db, user_id)

    items = score_and_select_recommendations(
        eligible,
        collection=collection,
        user_budget=user_budget,
        budget_cap=effective_budget_cap,
        cuisine_affinities=cuisine_aff,
        restaurant_affinities=rest_aff,
        limit=max(1, min(12, limit)),
    )

    popular_restaurants = []
    if collection == "popular":
        _, user_lat, user_lng = get_user_delivery_coords(db, user_id)
        rest_rows = db.scalars(
            select(Restaurant)
            .where(Restaurant.city == target_city)
            .order_by(Restaurant.rating.desc(), Restaurant.id.asc())
        ).all()
        for r in rest_rows:
            summary = _build_restaurant_summary(r, user_lat, user_lng, at_time=at_time)
            if summary.is_currently_open:
                popular_restaurants.append(summary)
            if len(popular_restaurants) >= limit:
                break

    return RecommendationsResponse(
        collection=collection,
        city=target_city,
        applied_diet=diet,
        enforced_excluded_allergens=excluded_allergens,
        budget_cap_inr=effective_budget_cap,
        total=len(items),
        items=items,
        popular_restaurants=popular_restaurants,
    )
