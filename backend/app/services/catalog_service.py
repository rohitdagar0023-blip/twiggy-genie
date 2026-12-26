"""Reusable catalog search and menu retrieval services enforcing user profile safety."""

from __future__ import annotations

from datetime import datetime
import uuid

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Address, Dish, DishAllergen, Restaurant, UserProfile
from app.schemas.commerce import (
    EMPTY_ALLERGEN_NOTICE,
    DishListResponse,
    DishResponse,
    PublicCatalogPreviewResponse,
    RestaurantListResponse,
    RestaurantMenuResponse,
    RestaurantSummary,
)
from app.schemas.common import VegType
from app.services.allergen_guard import effective_excluded_allergens, get_allergen_notice
from app.services.auth_service import SYNTHETIC_CITY_COORDS
from app.services.catalog_guard import wrap_untrusted_catalog_text
from app.services.diet_guard import intersect_veg_type_filter
from app.services.policy import (
    CommerceError,
    estimate_eta_minutes,
    estimate_travel_minutes,
    evaluate_restaurant_availability,
    haversine_km,
)


def get_user_profile_or_error(session: Session, user_id: uuid.UUID) -> UserProfile:
    profile = session.get(UserProfile, user_id)
    if profile is None:
        raise CommerceError("User profile not found.", status_code=404, code="profile_not_found")
    return profile


def get_user_delivery_coords(
    session: Session,
    user_id: uuid.UUID,
    address_id: uuid.UUID | None = None,
) -> tuple[Address | None, float | None, float | None]:
    """Return user's selected/default address and its coordinates (with city centroid fallback)."""
    address: Address | None = None
    if address_id is not None:
        address = session.scalar(
            select(Address).where(Address.id == address_id, Address.user_id == user_id)
        )
        if address is None:
            raise CommerceError(
                "Delivery address not found for this user.",
                status_code=404,
                code="address_not_found",
            )
    else:
        address = session.scalar(
            select(Address)
            .where(Address.user_id == user_id)
            .order_by(Address.is_default.desc(), Address.created_at.asc())
            .limit(1)
        )

    if address is not None and address.lat is not None and address.lng is not None:
        return address, float(address.lat), float(address.lng)

    profile = session.get(UserProfile, user_id)
    fallback_city = address.city if address is not None else (profile.city if profile else None)
    if fallback_city and fallback_city in SYNTHETIC_CITY_COORDS:
        lat, lng = SYNTHETIC_CITY_COORDS[fallback_city]
        return address, lat, lng

    return address, None, None


def _safe_dish_counts_by_restaurant(
    session: Session,
    restaurant_ids: list[str],
    profile: UserProfile,
) -> dict[str, int]:
    """Count dishes matching the user's saved diet & allergen exclusions per restaurant."""
    if not restaurant_ids:
        return {}
    allowed_vegs = intersect_veg_type_filter(profile.diet, None)
    excluded = effective_excluded_allergens(profile.allergens, None)
    stmt = (
        select(Dish.restaurant_id, func.count(Dish.id))
        .where(
            Dish.restaurant_id.in_(restaurant_ids),
            Dish.veg_type.in_(allowed_vegs),
        )
    )
    if profile.diet == "jain":
        stmt = stmt.where(Dish.jain_friendly.is_(True))
    if excluded:
        stmt = stmt.where(
            ~exists(
                select(DishAllergen.dish_id).where(
                    DishAllergen.dish_id == Dish.id,
                    DishAllergen.allergen.in_(excluded),
                )
            )
        )
    stmt = stmt.group_by(Dish.restaurant_id)
    return {str(rid): int(cnt) for rid, cnt in session.execute(stmt).all()}


def _build_restaurant_summary(
    restaurant: Restaurant,
    user_lat: float | None,
    user_lng: float | None,
    at_time: datetime | None = None,
    available_dishes_count: int | None = None,
) -> RestaurantSummary:
    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    untrusted_desc = wrap_untrusted_catalog_text(restaurant.description)
    distance_km: float | None = None
    travel_minutes: int | None = None
    if user_lat is not None and user_lng is not None:
        distance_km = haversine_km(restaurant.lat, restaurant.lng, user_lat, user_lng)
        travel_minutes = estimate_travel_minutes(distance_km)

    return RestaurantSummary(
        id=restaurant.id,
        name=restaurant.name,
        city=restaurant.city,
        cuisine=restaurant.cuisine,
        description=untrusted_desc.data,
        description_is_untrusted=untrusted_desc.is_untrusted,
        injection_detected=untrusted_desc.injection_detected,
        lat=restaurant.lat,
        lng=restaurant.lng,
        rating=float(restaurant.rating),
        open_hours=restaurant.open_hours,
        is_open=restaurant.is_open,
        is_currently_open=avail.is_currently_open,
        availability_reason=avail.reason,
        price_band=restaurant.price_band,
        distance_km=distance_km,
        estimated_travel_minutes=travel_minutes,
        available_dishes_count=available_dishes_count,
    )


def _build_dish_response(
    dish: Dish,
    restaurant: Restaurant,
    user_lat: float | None,
    user_lng: float | None,
    at_time: datetime | None = None,
) -> DishResponse:
    avail = evaluate_restaurant_availability(restaurant, at_time=at_time)
    allergens = sorted(row.allergen for row in dish.allergen_rows)
    distance_km: float | None = None
    eta_minutes: int | None = None
    if user_lat is not None and user_lng is not None:
        distance_km = haversine_km(restaurant.lat, restaurant.lng, user_lat, user_lng)
        eta_minutes = estimate_eta_minutes(dish.prep_minutes, distance_km)

    return DishResponse(
        id=dish.id,
        restaurant_id=dish.restaurant_id,
        restaurant_name=restaurant.name,
        city=restaurant.city,
        cuisine=restaurant.cuisine,
        restaurant_is_currently_open=avail.is_currently_open,
        name=dish.name,
        veg_type=VegType(dish.veg_type),
        jain_friendly=dish.jain_friendly,
        spice_level=dish.spice_level,
        allergens=allergens,
        allergen_notice=get_allergen_notice(allergens),
        price=dish.price,
        prep_minutes=dish.prep_minutes,
        rating=float(dish.rating),
        restaurant_rating=float(restaurant.rating),
        distance_km=distance_km,
        eta_minutes=eta_minutes,
    )


def search_restaurants(
    session: Session,
    user_id: uuid.UUID,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    q: str | None = None,
    min_rating: float | None = None,
    price_band: int | None = None,
    is_open: bool | None = None,
    max_eta_minutes: int | None = None,
    limit: int = 20,
    offset: int = 0,
    at_time: datetime | None = None,
) -> RestaurantListResponse:
    """Search restaurants with optional city, cuisine, rating, open status, and ETA filters."""
    profile = get_user_profile_or_error(session, user_id)
    _, user_lat, user_lng = get_user_delivery_coords(session, user_id)

    stmt = select(Restaurant)
    effective_city = city.strip() if city and city.strip() else profile.city
    if effective_city:
        stmt = stmt.where(func.lower(Restaurant.city) == effective_city.lower())
    if cuisine and cuisine.strip():
        stmt = stmt.where(func.lower(Restaurant.cuisine) == cuisine.strip().lower())
    if q and q.strip():
        pattern = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            func.lower(Restaurant.name).like(pattern)
            | func.lower(Restaurant.cuisine).like(pattern)
        )
    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= min_rating)
    if price_band is not None:
        stmt = stmt.where(Restaurant.price_band == price_band)
    if is_open is not None:
        stmt = stmt.where(Restaurant.is_open.is_(is_open))

    stmt = stmt.order_by(Restaurant.rating.desc(), Restaurant.id.asc())
    rows = list(session.scalars(stmt))
    dish_counts = _safe_dish_counts_by_restaurant(session, [r.id for r in rows], profile)

    summaries = [
        _build_restaurant_summary(
            r,
            user_lat,
            user_lng,
            at_time=at_time,
            available_dishes_count=dish_counts.get(r.id, 0),
        )
        for r in rows
    ]

    if is_open is True:
        summaries = [s for s in summaries if s.is_currently_open]
    if max_eta_minutes is not None:
        # Compare minimum possible ETA using shortest restaurant prep time (10m) or travel time.
        summaries = [
            s
            for s in summaries
            if s.estimated_travel_minutes is not None and (s.estimated_travel_minutes + 10) <= max_eta_minutes
        ]

    total = len(summaries)
    paged = summaries[offset : offset + limit]
    return RestaurantListResponse(total=total, items=paged)


def get_restaurant_detail(
    session: Session,
    user_id: uuid.UUID,
    restaurant_id: str,
    *,
    at_time: datetime | None = None,
) -> RestaurantSummary:
    """Retrieve a single restaurant by original ID (e.g. R001)."""
    restaurant = session.get(Restaurant, restaurant_id.strip())
    if restaurant is None:
        raise CommerceError(
            f"Restaurant {restaurant_id!r} not found.",
            status_code=404,
            code="restaurant_not_found",
        )
    profile = get_user_profile_or_error(session, user_id)
    _, user_lat, user_lng = get_user_delivery_coords(session, user_id)
    counts = _safe_dish_counts_by_restaurant(session, [restaurant.id], profile)
    return _build_restaurant_summary(
        restaurant,
        user_lat,
        user_lng,
        at_time=at_time,
        available_dishes_count=counts.get(restaurant.id, 0),
    )


def search_dishes(
    session: Session,
    user_id: uuid.UUID,
    *,
    restaurant_id: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    q: str | None = None,
    veg_type: str | None = None,
    jain_friendly: bool | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    spice_level: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    exclude_allergens: list[str] | None = None,
    max_eta_minutes: int | None = None,
    only_open: bool = False,
    limit: int = 50,
    offset: int = 0,
    at_time: datetime | None = None,
) -> DishListResponse:
    """Search dishes while strictly enforcing saved user profile diet & allergen rules."""
    profile = get_user_profile_or_error(session, user_id)
    _, user_lat, user_lng = get_user_delivery_coords(session, user_id)

    effective_veg_types = intersect_veg_type_filter(profile.diet, veg_type)
    excluded = effective_excluded_allergens(profile.allergens, exclude_allergens)

    if not effective_veg_types:
        return DishListResponse(
            total=0,
            applied_diet=profile.diet,
            enforced_excluded_allergens=excluded,
            items=[],
        )

    stmt = (
        select(Dish, Restaurant)
        .join(Restaurant, Restaurant.id == Dish.restaurant_id)
        .options(selectinload(Dish.allergen_rows))
        .where(Dish.veg_type.in_(effective_veg_types))
    )

    # Jain profile forces jain_friendly=True regardless of caller argument.
    if profile.diet == "jain":
        if jain_friendly is False:
            return DishListResponse(
                total=0,
                applied_diet=profile.diet,
                enforced_excluded_allergens=excluded,
                items=[],
            )
        stmt = stmt.where(Dish.jain_friendly.is_(True))
    elif jain_friendly is not None:
        stmt = stmt.where(Dish.jain_friendly.is_(jain_friendly))

    if excluded:
        has_excluded = exists(
            select(1).where(
                DishAllergen.dish_id == Dish.id,
                DishAllergen.allergen.in_(excluded),
            )
        )
        stmt = stmt.where(~has_excluded)

    if restaurant_id:
        stmt = stmt.where(Dish.restaurant_id == restaurant_id.strip())
    else:
        effective_city = city.strip() if city and city.strip() else profile.city
        if effective_city:
            stmt = stmt.where(func.lower(Restaurant.city) == effective_city.lower())

    if cuisine and cuisine.strip():
        stmt = stmt.where(func.lower(Restaurant.cuisine) == cuisine.strip().lower())
    if q and q.strip():
        pattern = f"%{q.strip().lower()}%"
        stmt = stmt.where(func.lower(Dish.name).like(pattern))
    if max_price is not None:
        stmt = stmt.where(Dish.price <= max_price)
    if min_rating is not None:
        stmt = stmt.where(Dish.rating >= min_rating)
    if spice_level is not None:
        stmt = stmt.where(Dish.spice_level == spice_level)
    if min_spice is not None:
        stmt = stmt.where(Dish.spice_level >= min_spice)
    if max_spice is not None:
        stmt = stmt.where(Dish.spice_level <= max_spice)
    if only_open:
        stmt = stmt.where(Restaurant.is_open.is_(True))

    stmt = stmt.order_by(Dish.rating.desc(), Dish.price.asc(), Dish.id.asc())
    rows = session.execute(stmt).all()

    items: list[DishResponse] = []
    for dish, restaurant in rows:
        item = _build_dish_response(dish, restaurant, user_lat, user_lng, at_time=at_time)
        if only_open and not item.restaurant_is_currently_open:
            continue
        if max_eta_minutes is not None:
            if item.eta_minutes is None or item.eta_minutes > max_eta_minutes:
                continue
        items.append(item)

    total = len(items)
    paged = items[offset : offset + limit]
    return DishListResponse(
        total=total,
        applied_diet=profile.diet,
        enforced_excluded_allergens=excluded,
        items=paged,
    )


def get_restaurant_menu(
    session: Session,
    user_id: uuid.UUID,
    restaurant_id: str,
    *,
    veg_type: str | None = None,
    jain_friendly: bool | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    spice_level: int | None = None,
    max_spice: int | None = None,
    exclude_allergens: list[str] | None = None,
    max_eta_minutes: int | None = None,
    q: str | None = None,
    at_time: datetime | None = None,
) -> RestaurantMenuResponse:
    """Retrieve a restaurant's menu filtered strictly by the user's saved profile."""
    restaurant_summary = get_restaurant_detail(
        session, user_id, restaurant_id, at_time=at_time
    )
    dish_result = search_dishes(
        session,
        user_id,
        restaurant_id=restaurant_summary.id,
        veg_type=veg_type,
        jain_friendly=jain_friendly,
        max_price=max_price,
        min_rating=min_rating,
        spice_level=spice_level,
        max_spice=max_spice,
        exclude_allergens=exclude_allergens,
        max_eta_minutes=max_eta_minutes,
        q=q,
        limit=100,
        offset=0,
        at_time=at_time,
    )
    return RestaurantMenuResponse(
        restaurant=restaurant_summary,
        applied_diet=dish_result.applied_diet,
        enforced_excluded_allergens=dish_result.enforced_excluded_allergens,
        total_dishes=dish_result.total,
        dishes=dish_result.items,
    )


def get_public_catalog_preview(
    session: Session,
    *,
    city: str | None = None,
    cuisine: str | None = None,
    q: str | None = None,
    min_rating: float | None = None,
    max_price: int | None = None,
    only_open: bool = False,
    limit: int = 24,
    at_time: datetime | None = None,
) -> PublicCatalogPreviewResponse:
    """Read-only zero-PII public preview for logged-out homepage/Discover filtering.

    Exposes only non-personal catalog rows (restaurants and dishes) using existing
    untrusted-text screening and live IST open-hours checks. Cart and ordering
    endpoints continue to require bearer authentication.
    """
    effective_city = city.strip() if city and city.strip() else "Bengaluru"
    coords = SYNTHETIC_CITY_COORDS.get(effective_city)
    if coords is None:
        # Match case-insensitively against known dataset cities
        for known_city, known_coords in SYNTHETIC_CITY_COORDS.items():
            if known_city.lower() == effective_city.lower():
                effective_city = known_city
                coords = known_coords
                break
    user_lat, user_lng = coords if coords is not None else (None, None)

    rest_stmt = (
        select(Restaurant)
        .where(func.lower(Restaurant.city) == effective_city.lower())
        .order_by(Restaurant.rating.desc(), Restaurant.id.asc())
    )
    all_city_restaurants = list(session.scalars(rest_stmt))
    city_restaurant_ids = [r.id for r in all_city_restaurants]

    raw_counts: dict[str, int] = {}
    if city_restaurant_ids:
        raw_counts = {
            str(rid): int(cnt)
            for rid, cnt in session.execute(
                select(Dish.restaurant_id, func.count(Dish.id))
                .where(Dish.restaurant_id.in_(city_restaurant_ids))
                .group_by(Dish.restaurant_id)
            ).all()
        }

    open_count = 0
    rest_summaries: list[RestaurantSummary] = []
    q_lower = q.strip().lower() if q and q.strip() else ""
    cuisine_lower = cuisine.strip().lower() if cuisine and cuisine.strip() else ""

    for rest in all_city_restaurants:
        summary = _build_restaurant_summary(
            rest,
            user_lat,
            user_lng,
            at_time=at_time,
            available_dishes_count=raw_counts.get(rest.id, 0),
        )
        if summary.is_currently_open:
            open_count += 1
        if cuisine_lower and rest.cuisine.lower() != cuisine_lower:
            continue
        if q_lower and q_lower not in rest.name.lower() and q_lower not in rest.cuisine.lower():
            continue
        if min_rating is not None and summary.rating < min_rating:
            continue
        if only_open and not summary.is_currently_open:
            continue
        rest_summaries.append(summary)

    # Dish query restricted to public non-personal attributes
    dish_stmt = (
        select(Dish, Restaurant)
        .join(Restaurant, Restaurant.id == Dish.restaurant_id)
        .options(selectinload(Dish.allergen_rows))
        .where(func.lower(Restaurant.city) == effective_city.lower())
    )
    if cuisine_lower:
        dish_stmt = dish_stmt.where(func.lower(Restaurant.cuisine) == cuisine_lower)
    if q_lower:
        pattern = f"%{q_lower}%"
        dish_stmt = dish_stmt.where(
            func.lower(Dish.name).like(pattern) | func.lower(Restaurant.name).like(pattern)
        )
    if min_rating is not None:
        dish_stmt = dish_stmt.where(Dish.rating >= min_rating)
    if max_price is not None:
        dish_stmt = dish_stmt.where(Dish.price <= max_price)
    if only_open:
        dish_stmt = dish_stmt.where(Restaurant.is_open.is_(True))

    dish_stmt = dish_stmt.order_by(Dish.rating.desc(), Dish.price.asc(), Dish.id.asc())
    dish_rows = session.execute(dish_stmt).all()

    dishes: list[DishResponse] = []
    for dish, rest in dish_rows:
        item = _build_dish_response(dish, rest, user_lat, user_lng, at_time=at_time)
        if only_open and not item.restaurant_is_currently_open:
            continue
        dishes.append(item)

    capped_limit = max(1, min(limit, 60))
    return PublicCatalogPreviewResponse(
        city=effective_city,
        open_count=open_count,
        total_restaurants=len(rest_summaries),
        total_dishes=len(dishes),
        late_night_cities=["Mumbai", "Hyderabad", "Chennai"],
        restaurants=rest_summaries[:capped_limit],
        dishes=dishes[:capped_limit],
    )
