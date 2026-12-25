"""Validated, idempotent production PostgreSQL seeder for Twiggy Genie.

Reads unmodified backend/data/restaurants.json and backend/data/dishes.json,
validates all 120 restaurants, 3,000 dishes, FKs, diets, and allergens BEFORE
opening any write transaction, and inserts via ON CONFLICT DO NOTHING.

Safety guarantees:
- Strictly reads DATABASE_URL from environment variables (never logs passwords).
- Never deletes, truncates, or modifies existing user accounts, carts, or orders.
- Never modifies original dataset files.
- Empty allergens[] means no listed allergens, NOT guaranteed freedom from cross-contact.

Usage (from project root):
    python scripts/seed.py --dry-run       # Validate dataset only (no DB required)
    python scripts/seed.py --verify-only   # Check current DB counts without writing
    python scripts/seed.py                 # Safe idempotent production seed
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from decimal import Decimal
import json
from pathlib import Path
import re
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.dialects.postgresql import insert  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.database import (  # noqa: E402
    SessionLocal,
    validate_database_connection,
)
from app.models import (  # noqa: E402
    ALLOWED_ALLERGENS,
    ALLOWED_VEG_TYPES,
    Dish,
    DishAllergen,
    Order,
    Restaurant,
    User,
)

EXPECTED_RESTAURANT_COUNT = 120
EXPECTED_DISH_COUNT = 3000

REQUIRED_RESTAURANT_KEYS: frozenset[str] = frozenset(
    {
        "id",
        "name",
        "city",
        "cuisine",
        "description",
        "lat",
        "lng",
        "rating",
        "open_hours",
        "is_open",
        "price_band",
    }
)
REQUIRED_DISH_KEYS: frozenset[str] = frozenset(
    {
        "id",
        "restaurant_id",
        "name",
        "veg_type",
        "jain_friendly",
        "spice_level",
        "allergens",
        "price",
        "prep_minutes",
        "rating",
    }
)

RESTAURANT_ID_RE = re.compile(r"^R\d{3}$")
DISH_ID_RE = re.compile(r"^D\d{4}$")
ALLOWED_ALLERGEN_SET = frozenset(ALLOWED_ALLERGENS)
ALLOWED_VEG_TYPE_SET = frozenset(ALLOWED_VEG_TYPES)


class DatasetValidationError(ValueError):
    """Raised when source dataset fails pre-insert integrity or safety checks."""


@dataclass(frozen=True)
class ValidationSummary:
    restaurant_count: int
    dish_count: int
    dish_allergen_rows: int
    empty_allergen_dishes: int
    spice_zero_dishes: int
    closed_restaurants: int


def _is_strict_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_strict_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_non_empty_str(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


def load_dataset(data_dir: Path) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """Load unmodified restaurants.json and dishes.json from `data_dir`."""
    restaurants_path = data_dir / "restaurants.json"
    dishes_path = data_dir / "dishes.json"

    if not restaurants_path.is_file():
        raise DatasetValidationError(f"Missing required file: {restaurants_path}")
    if not dishes_path.is_file():
        raise DatasetValidationError(f"Missing required file: {dishes_path}")

    restaurants = json.loads(restaurants_path.read_text(encoding="utf-8"))
    dishes = json.loads(dishes_path.read_text(encoding="utf-8"))

    if not isinstance(restaurants, list):
        raise DatasetValidationError("restaurants.json must contain a JSON array.")
    if not isinstance(dishes, list):
        raise DatasetValidationError("dishes.json must contain a JSON array.")

    return restaurants, dishes


def validate_dataset(
    restaurants: list[dict[str, object]],
    dishes: list[dict[str, object]],
) -> ValidationSummary:
    """Validate all dataset integrity, FK, dietary, and allergen rules before inserting."""
    errors: list[str] = []

    if len(restaurants) != EXPECTED_RESTAURANT_COUNT:
        errors.append(
            f"Expected exactly {EXPECTED_RESTAURANT_COUNT} restaurants, found {len(restaurants)}."
        )
    if len(dishes) != EXPECTED_DISH_COUNT:
        errors.append(f"Expected exactly {EXPECTED_DISH_COUNT} dishes, found {len(dishes)}.")

    restaurant_ids: set[str] = set()
    closed_restaurants = 0

    for idx, r in enumerate(restaurants):
        if not isinstance(r, dict):
            errors.append(f"restaurants[{idx}] is not a JSON object.")
            continue

        missing_keys = REQUIRED_RESTAURANT_KEYS - r.keys()
        if missing_keys:
            errors.append(f"restaurants[{idx}] missing required keys: {sorted(missing_keys)}")
            continue

        rid = r["id"]
        if not isinstance(rid, str) or not RESTAURANT_ID_RE.match(rid):
            errors.append(f"restaurants[{idx}] has invalid id format: {rid!r}")
            continue
        if rid in restaurant_ids:
            errors.append(f"Duplicate restaurant id detected: {rid}")
        else:
            restaurant_ids.add(rid)

        for field in ("name", "city", "cuisine", "description", "open_hours"):
            if not _is_non_empty_str(r[field]):
                errors.append(f"Restaurant {rid} has invalid/empty {field!r}.")

        if not _is_strict_number(r["lat"]) or not (-90 <= float(r["lat"]) <= 90):
            errors.append(f"Restaurant {rid} has invalid lat: {r['lat']!r}")
        if not _is_strict_number(r["lng"]) or not (-180 <= float(r["lng"]) <= 180):
            errors.append(f"Restaurant {rid} has invalid lng: {r['lng']!r}")
        if not _is_strict_number(r["rating"]) or not (0 <= float(r["rating"]) <= 5):
            errors.append(f"Restaurant {rid} has invalid rating: {r['rating']!r}")
        if not isinstance(r["is_open"], bool):
            errors.append(
                f"Restaurant {rid} is_open must be boolean, got {type(r['is_open']).__name__}."
            )
        elif not r["is_open"]:
            closed_restaurants += 1
        if not _is_strict_int(r["price_band"]) or not (1 <= int(r["price_band"]) <= 4):
            errors.append(f"Restaurant {rid} has invalid price_band: {r['price_band']!r}")

    dish_ids: set[str] = set()
    dish_allergen_rows = 0
    empty_allergen_dishes = 0
    spice_zero_dishes = 0

    for idx, d in enumerate(dishes):
        if not isinstance(d, dict):
            errors.append(f"dishes[{idx}] is not a JSON object.")
            continue

        missing_keys = REQUIRED_DISH_KEYS - d.keys()
        if missing_keys:
            if "allergens" in missing_keys:
                errors.append(
                    f"dishes[{idx}] (id={d.get('id')!r}) is missing required 'allergens' field — failing safely."
                )
            else:
                errors.append(f"dishes[{idx}] missing required keys: {sorted(missing_keys)}")
            continue

        did = d["id"]
        if not isinstance(did, str) or not DISH_ID_RE.match(did):
            errors.append(f"dishes[{idx}] has invalid id format: {did!r}")
            continue
        if did in dish_ids:
            errors.append(f"Duplicate dish id detected: {did}")
        else:
            dish_ids.add(did)

        rest_id = d["restaurant_id"]
        if not isinstance(rest_id, str) or rest_id not in restaurant_ids:
            errors.append(f"Dish {did} references unknown restaurant_id: {rest_id!r}")

        if not _is_non_empty_str(d["name"]):
            errors.append(f"Dish {did} has empty/invalid name.")

        veg_type = d["veg_type"]
        if not isinstance(veg_type, str) or veg_type not in ALLOWED_VEG_TYPE_SET:
            errors.append(
                f"Dish {did} has invalid veg_type: {veg_type!r} (expected one of {sorted(ALLOWED_VEG_TYPE_SET)})."
            )

        if not isinstance(d["jain_friendly"], bool):
            errors.append(
                f"Dish {did} jain_friendly must be boolean, got {type(d['jain_friendly']).__name__}."
            )
        elif d["jain_friendly"] and veg_type != "veg":
            errors.append(f"Dish {did} cannot be jain_friendly=True when veg_type={veg_type!r}.")

        spice_level = d["spice_level"]
        if not _is_strict_int(spice_level) or not (0 <= int(spice_level) <= 5):
            errors.append(
                f"Dish {did} has invalid spice_level: {spice_level!r} (expected integer 0..5)."
            )
        elif int(spice_level) == 0:
            spice_zero_dishes += 1

        if not _is_strict_int(d["price"]) or int(d["price"]) <= 0:
            errors.append(f"Dish {did} has invalid price: {d['price']!r}")
        if not _is_strict_int(d["prep_minutes"]) or int(d["prep_minutes"]) <= 0:
            errors.append(f"Dish {did} has invalid prep_minutes: {d['prep_minutes']!r}")
        if not _is_strict_number(d["rating"]) or not (0 <= float(d["rating"]) <= 5):
            errors.append(f"Dish {did} has invalid rating: {d['rating']!r}")

        allergens = d["allergens"]
        if not isinstance(allergens, list):
            errors.append(
                f"Dish {did} allergens must be a list of strings, got {type(allergens).__name__} — failing safely."
            )
            continue

        if len(allergens) == 0:
            empty_allergen_dishes += 1
        else:
            seen_for_dish: set[str] = set()
            for allergen in allergens:
                if not isinstance(allergen, str) or allergen not in ALLOWED_ALLERGEN_SET:
                    errors.append(
                        f"Dish {did} has invalid allergen {allergen!r} "
                        f"(expected one of {sorted(ALLOWED_ALLERGEN_SET)})."
                    )
                elif allergen in seen_for_dish:
                    errors.append(f"Dish {did} contains duplicate allergen {allergen!r}.")
                else:
                    seen_for_dish.add(allergen)
                    dish_allergen_rows += 1

    if errors:
        preview = "\n".join(f"  - {msg}" for msg in errors[:20])
        suffix = f"\n  ... and {len(errors) - 20} more error(s)." if len(errors) > 20 else ""
        raise DatasetValidationError(
            f"Dataset validation failed with {len(errors)} error(s):\n{preview}{suffix}"
        )

    return ValidationSummary(
        restaurant_count=len(restaurants),
        dish_count=len(dishes),
        dish_allergen_rows=dish_allergen_rows,
        empty_allergen_dishes=empty_allergen_dishes,
        spice_zero_dishes=spice_zero_dishes,
        closed_restaurants=closed_restaurants,
    )


def read_table_counts(session: Session) -> dict[str, int]:
    """Read current catalog and protected user/order counts (never modifies user/order tables)."""
    return {
        "db_restaurants": int(session.scalar(select(func.count()).select_from(Restaurant)) or 0),
        "db_dishes": int(session.scalar(select(func.count()).select_from(Dish)) or 0),
        "db_dish_allergens": int(session.scalar(select(func.count()).select_from(DishAllergen)) or 0),
        "db_users": int(session.scalar(select(func.count()).select_from(User)) or 0),
        "db_orders": int(session.scalar(select(func.count()).select_from(Order)) or 0),
    }


def seed_database(
    session: Session,
    data_dir: Path | None = None,
) -> dict[str, int]:
    """Validate and idempotently seed restaurants, dishes, and dish_allergens.

    Strictly additive (ON CONFLICT DO NOTHING). Never deletes or alters existing
    restaurants, dishes, users, carts, or orders.
    """
    resolved_dir = data_dir or get_settings().data_dir
    restaurants, dishes = load_dataset(resolved_dir)
    summary = validate_dataset(restaurants, dishes)

    before = read_table_counts(session)

    rest_rows = [
        {
            "id": str(r["id"]),
            "name": str(r["name"]),
            "city": str(r["city"]),
            "cuisine": str(r["cuisine"]),
            "description": str(r["description"]),
            "lat": float(r["lat"]),
            "lng": float(r["lng"]),
            "rating": Decimal(str(r["rating"])),
            "open_hours": str(r["open_hours"]),
            "is_open": bool(r["is_open"]),
            "price_band": int(r["price_band"]),
        }
        for r in restaurants
    ]
    session.execute(
        insert(Restaurant).values(rest_rows).on_conflict_do_nothing(index_elements=["id"])
    )

    for start in range(0, len(dishes), 500):
        batch = dishes[start : start + 500]
        dish_rows = [
            {
                "id": str(d["id"]),
                "restaurant_id": str(d["restaurant_id"]),
                "name": str(d["name"]),
                "veg_type": str(d["veg_type"]),
                "jain_friendly": bool(d["jain_friendly"]),
                "spice_level": int(d["spice_level"]),
                "price": int(d["price"]),
                "prep_minutes": int(d["prep_minutes"]),
                "rating": Decimal(str(d["rating"])),
            }
            for d in batch
        ]
        session.execute(
            insert(Dish).values(dish_rows).on_conflict_do_nothing(index_elements=["id"])
        )

    allergen_rows = [
        {"dish_id": str(d["id"]), "allergen": str(allergen)}
        for d in dishes
        for allergen in d["allergens"]
    ]
    for start in range(0, len(allergen_rows), 1000):
        batch = allergen_rows[start : start + 1000]
        session.execute(
            insert(DishAllergen)
            .values(batch)
            .on_conflict_do_nothing(index_elements=["dish_id", "allergen"])
        )

    session.commit()
    after = read_table_counts(session)

    return {
        "validated_restaurants": summary.restaurant_count,
        "validated_dishes": summary.dish_count,
        "validated_dish_allergens": summary.dish_allergen_rows,
        "empty_allergen_dishes": summary.empty_allergen_dishes,
        "spice_zero_dishes": summary.spice_zero_dishes,
        "closed_restaurants": summary.closed_restaurants,
        "inserted_restaurants": after["db_restaurants"] - before["db_restaurants"],
        "inserted_dishes": after["db_dishes"] - before["db_dishes"],
        "inserted_dish_allergens": after["db_dish_allergens"] - before["db_dish_allergens"],
        **after,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Safe idempotent Twiggy production seeder.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate dataset files locally without connecting to PostgreSQL.",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Connect to PostgreSQL and print row counts without inserting data.",
    )
    args = parser.parse_args()

    settings = get_settings()
    restaurants, dishes = load_dataset(settings.data_dir)
    summary = validate_dataset(restaurants, dishes)

    if args.dry_run:
        print("DRY RUN — Dataset validation PASSED (no database connection made):")
        print(f"  restaurants:           {summary.restaurant_count}")
        print(f"  dishes:                {summary.dish_count}")
        print(f"  dish_allergens:        {summary.dish_allergen_rows}")
        print(
            f"  empty allergens[]:     {summary.empty_allergen_dishes} "
            "(no listed allergens — NOT certified freedom from cross-contact)"
        )
        print(f"  spice_level=0 dishes:  {summary.spice_zero_dishes}")
        print(f"  closed restaurants:    {summary.closed_restaurants}")
        return

    print(f"Connecting to PostgreSQL: {settings.redacted_database_url}")
    validate_database_connection()

    with SessionLocal() as session:
        if args.verify_only:
            counts = read_table_counts(session)
            print("Current database counts (read-only verify):")
            for k, v in counts.items():
                print(f"  {k}: {v}")
            return

        counts = seed_database(session, settings.data_dir)

    print("Production seed complete (idempotent, existing users & orders untouched):")
    print(f"  restaurants:    {counts['db_restaurants']} (inserted {counts['inserted_restaurants']})")
    print(f"  dishes:         {counts['db_dishes']} (inserted {counts['inserted_dishes']})")
    print(f"  dish_allergens: {counts['db_dish_allergens']} (inserted {counts['inserted_dish_allergens']})")
    print(f"  users (kept):   {counts['db_users']}")
    print(f"  orders (kept):  {counts['db_orders']}")
    print(
        f"  (info) dishes with empty allergens[]: {counts['empty_allergen_dishes']} "
        "— means no listed allergens, NOT guaranteed freedom from cross-contact."
    )


if __name__ == "__main__":
    main()
