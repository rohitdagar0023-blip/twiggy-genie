"""Independent backend allergen enforcement guard.

Compares only dataset-declared allergens (`dish_allergens`) against the user's
saved profile allergens. Never invents ingredient information.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from app.services.policy import CommerceError

EMPTY_ALLERGEN_NOTICE = (
    "No allergens listed in dataset for this item. This is not medically certified "
    "freedom from cross-contact or unlisted ingredients."
)


@dataclass(frozen=True)
class AllergenCheckResult:
    allowed: bool
    conflicting_allergens: tuple[str, ...]
    notice: str | None = None


def effective_excluded_allergens(
    profile_allergens: Iterable[str],
    extra_excluded: Iterable[str] | None = None,
) -> list[str]:
    """Always enforce saved profile allergens; caller arguments may only add exclusions."""
    merged = {a.strip().lower() for a in profile_allergens if a and a.strip()}
    if extra_excluded:
        merged.update(a.strip().lower() for a in extra_excluded if a and a.strip())
    return sorted(merged)


def get_allergen_notice(dish_allergens: Iterable[str]) -> str | None:
    """Return an honest cross-contact caveat whenever dataset allergens list is empty."""
    cleaned = [a.strip().lower() for a in dish_allergens if a and a.strip()]
    return EMPTY_ALLERGEN_NOTICE if not cleaned else None


def check_allergen_compliance(
    dish_allergens: Iterable[str],
    profile_allergens: Iterable[str],
    extra_excluded: Iterable[str] | None = None,
) -> AllergenCheckResult:
    """Check whether a dish's dataset allergen list intersects excluded allergens."""
    declared = {a.strip().lower() for a in dish_allergens if a and a.strip()}
    excluded = set(effective_excluded_allergens(profile_allergens, extra_excluded))
    conflicts = tuple(sorted(declared & excluded))

    if conflicts:
        return AllergenCheckResult(allowed=False, conflicting_allergens=conflicts)

    return AllergenCheckResult(
        allowed=True,
        conflicting_allergens=(),
        notice=EMPTY_ALLERGEN_NOTICE if not declared else None,
    )


def enforce_allergens_or_raise(
    dish_id: str,
    dish_name: str,
    dish_allergens: Iterable[str],
    profile_allergens: Iterable[str],
    extra_excluded: Iterable[str] | None = None,
) -> None:
    """Raise CommerceError(400, 'allergen_violation') on any dataset allergen intersection."""
    result = check_allergen_compliance(dish_allergens, profile_allergens, extra_excluded)
    if not result.allowed:
        raise CommerceError(
            f"Dish {dish_name} ({dish_id}) contains blocked allergen(s): "
            f"{', '.join(result.conflicting_allergens)}.",
            status_code=400,
            code="allergen_violation",
        )
