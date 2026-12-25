"""Independent backend diet enforcement guard.

Strictly enforces the authenticated user's saved profile diet without allowing
caller or model arguments to weaken or override it.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.services.policy import CommerceError

SUPPORTED_DIETS: frozenset[str] = frozenset({"veg", "jain", "eggetarian", "nonveg"})


@dataclass(frozen=True)
class DietCheckResult:
    allowed: bool
    profile_diet: str
    dish_veg_type: str
    dish_jain_friendly: bool
    reason: str | None = None


def allowed_veg_types_for_diet(diet: str) -> frozenset[str]:
    """Return allowed dish veg_type values for a user's saved diet."""
    normalized = diet.strip().lower()
    if normalized in ("veg", "jain"):
        return frozenset({"veg"})
    if normalized == "eggetarian":
        return frozenset({"veg", "egg"})
    if normalized == "nonveg":
        return frozenset({"veg", "egg", "nonveg"})
    raise CommerceError(
        f"Unsupported profile diet: {diet!r}",
        status_code=400,
        code="invalid_diet",
    )


def intersect_veg_type_filter(
    profile_diet: str,
    requested_veg_type: str | None,
) -> frozenset[str]:
    """Intersect a caller-requested veg_type with the user's saved profile diet.

    Caller arguments may narrow results, NEVER widen them beyond the profile diet.
    """
    allowed = allowed_veg_types_for_diet(profile_diet)
    if requested_veg_type is None:
        return allowed
    requested = requested_veg_type.strip().lower()
    return allowed & {requested}


def check_diet_compliance(
    veg_type: str,
    jain_friendly: bool,
    profile_diet: str,
) -> DietCheckResult:
    """Evaluate whether a dish strictly satisfies the user's saved dietary preference."""
    allowed = allowed_veg_types_for_diet(profile_diet)
    normalized_diet = profile_diet.strip().lower()
    normalized_veg = veg_type.strip().lower()

    if normalized_veg not in allowed:
        return DietCheckResult(
            allowed=False,
            profile_diet=normalized_diet,
            dish_veg_type=normalized_veg,
            dish_jain_friendly=bool(jain_friendly),
            reason=f"veg_type '{normalized_veg}' is not allowed for diet '{normalized_diet}'",
        )

    if normalized_diet == "jain" and not jain_friendly:
        return DietCheckResult(
            allowed=False,
            profile_diet=normalized_diet,
            dish_veg_type=normalized_veg,
            dish_jain_friendly=bool(jain_friendly),
            reason="dish is not marked jain_friendly for diet 'jain'",
        )

    return DietCheckResult(
        allowed=True,
        profile_diet=normalized_diet,
        dish_veg_type=normalized_veg,
        dish_jain_friendly=bool(jain_friendly),
    )


def enforce_diet_or_raise(
    dish_id: str,
    dish_name: str,
    veg_type: str,
    jain_friendly: bool,
    profile_diet: str,
) -> None:
    """Raise CommerceError(400, 'diet_violation') if a dish violates the saved diet."""
    result = check_diet_compliance(veg_type, jain_friendly, profile_diet)
    if not result.allowed:
        raise CommerceError(
            f"Dish {dish_name} ({dish_id}) violates your saved dietary preference "
            f"({result.profile_diet}): {result.reason}.",
            status_code=400,
            code="diet_violation",
        )
