"""Shared policy, dietary, allergen, availability, and Haversine ETA helpers.

Used by both the Commerce REST API and MCP tools so safety rules never diverge.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, time
import math
from zoneinfo import ZoneInfo

from app.config import get_settings
from app.models import Restaurant

# All 6 Twiggy cities operate in India Standard Time.
IST = ZoneInfo("Asia/Kolkata")
EARTH_RADIUS_KM = 6371.0088


class CommerceError(Exception):
    """Domain error mapped cleanly to HTTP/MCP responses with structured error code."""

    def __init__(self, message: str, status_code: int = 400, code: str = "commerce_error") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


@dataclass(frozen=True)
class AvailabilityStatus:
    is_currently_open: bool
    reason: str


def allowed_veg_types_for_diet(diet: str) -> frozenset[str]:
    """Return allowed dish veg_type values for a saved user profile diet.

    Rules:
    - veg: only 'veg'
    - eggetarian: 'veg' and 'egg'
    - nonveg: 'veg', 'egg', and 'nonveg'
    - jain: only 'veg' (plus jain_friendly=True checked separately)
    """
    if diet in ("veg", "jain"):
        return frozenset({"veg"})
    if diet == "eggetarian":
        return frozenset({"veg", "egg"})
    if diet == "nonveg":
        return frozenset({"veg", "egg", "nonveg"})
    raise CommerceError(f"Unsupported profile diet: {diet!r}", status_code=400, code="invalid_diet")


def dish_satisfies_diet(veg_type: str, jain_friendly: bool, profile_diet: str) -> bool:
    """Strictly check whether a dish satisfies the user's saved profile diet."""
    allowed = allowed_veg_types_for_diet(profile_diet)
    if veg_type not in allowed:
        return False
    if profile_diet == "jain" and not jain_friendly:
        return False
    return True


def effective_excluded_allergens(
    profile_allergens: list[str] | tuple[str, ...],
    extra_excluded: list[str] | tuple[str, ...] | None = None,
) -> list[str]:
    """Always enforce saved profile allergens; caller arguments may only add exclusions."""
    merged = {a.strip().lower() for a in profile_allergens if a and a.strip()}
    if extra_excluded:
        merged.update(a.strip().lower() for a in extra_excluded if a and a.strip())
    return sorted(merged)


def parse_open_hours(open_hours: str) -> tuple[time, time]:
    """Parse 'HH:MM-HH:MM' into start and end time objects."""
    parts = open_hours.strip().split("-", 1)
    if len(parts) != 2:
        raise ValueError(f"Invalid open_hours format: {open_hours!r}")
    start_h, start_m = (int(x) for x in parts[0].strip().split(":", 1))
    end_h, end_m = (int(x) for x in parts[1].strip().split(":", 1))
    return time(hour=start_h, minute=start_m), time(hour=end_h, minute=end_m)


def evaluate_restaurant_availability(
    restaurant: Restaurant,
    at_time: datetime | None = None,
) -> AvailabilityStatus:
    """Check both `is_open` flag and `open_hours` (handles overnight windows like 18:00-02:00)."""
    if not restaurant.is_open:
        return AvailabilityStatus(is_currently_open=False, reason="restaurant_closed")

    try:
        start_t, end_t = parse_open_hours(restaurant.open_hours)
    except ValueError:
        # Fail closed on malformed operating hours.
        return AvailabilityStatus(is_currently_open=False, reason="invalid_open_hours")

    now_dt = at_time if at_time is not None else datetime.now(UTC)
    if now_dt.tzinfo is None:
        now_dt = now_dt.replace(tzinfo=UTC)
    local_t = now_dt.astimezone(IST).time()

    if start_t == end_t:
        # 24-hour window
        return AvailabilityStatus(is_currently_open=True, reason="open")
    if start_t < end_t:
        is_within = start_t <= local_t < end_t
    else:
        # Overnight window (e.g. 18:00-02:00)
        is_within = local_t >= start_t or local_t < end_t

    if is_within:
        return AvailabilityStatus(is_currently_open=True, reason="open")
    return AvailabilityStatus(is_currently_open=False, reason="outside_open_hours")


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return round(EARTH_RADIUS_KM * c, 2)


def estimate_travel_minutes(
    distance_km: float,
    speed_kmph: float | None = None,
    dispatch_buffer_minutes: int | None = None,
) -> int:
    """Convert distance to delivery travel minutes using configurable speed."""
    settings = get_settings()
    speed = speed_kmph if speed_kmph is not None else settings.avg_delivery_speed_kmph
    buffer_min = (
        dispatch_buffer_minutes
        if dispatch_buffer_minutes is not None
        else settings.delivery_dispatch_buffer_minutes
    )
    if speed <= 0:
        raise ValueError("Delivery speed must be positive.")
    return int(math.ceil((distance_km / speed) * 60.0)) + int(buffer_min)


def estimate_eta_minutes(
    prep_minutes: int,
    distance_km: float | None,
    speed_kmph: float | None = None,
    dispatch_buffer_minutes: int | None = None,
) -> int:
    """ETA = dish prep_minutes + dispatch buffer + Haversine travel time."""
    if distance_km is None:
        settings = get_settings()
        buffer_min = (
            dispatch_buffer_minutes
            if dispatch_buffer_minutes is not None
            else settings.delivery_dispatch_buffer_minutes
        )
        return int(prep_minutes) + int(buffer_min)
    return int(prep_minutes) + estimate_travel_minutes(
        distance_km, speed_kmph=speed_kmph, dispatch_buffer_minutes=dispatch_buffer_minutes
    )
