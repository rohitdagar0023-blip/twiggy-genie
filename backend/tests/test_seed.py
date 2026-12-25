"""Tests for dataset validation, idempotent PostgreSQL seeding, and schema invariants."""

from __future__ import annotations

import copy
from pathlib import Path
import sys
import uuid

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError, OperationalError

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.config import get_settings  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    Cart,
    CartItem,
    Dish,
    DishAllergen,
    Order,
    OrderItem,
    Restaurant,
    User,
    UserProfile,
)
from scripts.seed import (  # noqa: E402
    DatasetValidationError,
    load_dataset,
    seed_database,
    validate_dataset,
)

DATA_DIR = get_settings().data_dir


@pytest.fixture(scope="module")
def raw_dataset():
    return load_dataset(DATA_DIR)


# ---------------------------------------------------------------------------
# Pure validation tests (no live database required)
# ---------------------------------------------------------------------------


def test_real_dataset_passes_validation(raw_dataset):
    restaurants, dishes = raw_dataset
    summary = validate_dataset(restaurants, dishes)

    assert summary.restaurant_count == 120
    assert summary.dish_count == 3000
    assert summary.dish_allergen_rows == 3133
    assert summary.empty_allergen_dishes == 875
    assert summary.spice_zero_dishes == 430
    assert summary.closed_restaurants == 9


def test_validation_rejects_wrong_restaurant_count(raw_dataset):
    restaurants, dishes = raw_dataset
    with pytest.raises(DatasetValidationError, match="Expected exactly 120 restaurants"):
        validate_dataset(restaurants[:-1], dishes)


def test_validation_rejects_wrong_dish_count(raw_dataset):
    restaurants, dishes = raw_dataset
    with pytest.raises(DatasetValidationError, match="Expected exactly 3000 dishes"):
        validate_dataset(restaurants, dishes[:-1])


def test_validation_rejects_duplicate_restaurant_id(raw_dataset):
    restaurants, dishes = raw_dataset
    r_copy = copy.deepcopy(restaurants)
    r_copy[1]["id"] = r_copy[0]["id"]
    with pytest.raises(DatasetValidationError, match="Duplicate restaurant id"):
        validate_dataset(r_copy, dishes)


def test_validation_rejects_duplicate_dish_id(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[1]["id"] = d_copy[0]["id"]
    with pytest.raises(DatasetValidationError, match="Duplicate dish id"):
        validate_dataset(restaurants, d_copy)


def test_validation_rejects_unknown_restaurant_fk(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[0]["restaurant_id"] = "R999"
    with pytest.raises(DatasetValidationError, match="unknown restaurant_id"):
        validate_dataset(restaurants, d_copy)


def test_validation_fails_safely_on_missing_allergens_field(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    del d_copy[0]["allergens"]
    with pytest.raises(DatasetValidationError, match="missing required 'allergens' field"):
        validate_dataset(restaurants, d_copy)


def test_validation_fails_safely_on_null_allergens_field(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[0]["allergens"] = None
    with pytest.raises(DatasetValidationError, match="allergens must be a list"):
        validate_dataset(restaurants, d_copy)


def test_validation_rejects_invalid_allergen_value(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[0]["allergens"] = ["unknown_allergen"]
    with pytest.raises(DatasetValidationError, match="invalid allergen"):
        validate_dataset(restaurants, d_copy)


def test_validation_rejects_invalid_veg_type(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[0]["veg_type"] = "vegan"
    with pytest.raises(DatasetValidationError, match="invalid veg_type"):
        validate_dataset(restaurants, d_copy)


def test_validation_rejects_spice_level_out_of_range(raw_dataset):
    restaurants, dishes = raw_dataset
    d_copy = copy.deepcopy(dishes)
    d_copy[0]["spice_level"] = 6
    with pytest.raises(DatasetValidationError, match="invalid spice_level"):
        validate_dataset(restaurants, d_copy)


# ---------------------------------------------------------------------------
# Live PostgreSQL integration tests (skipped cleanly when DB is unreachable)
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def db_available():
    if engine is None:
        pytest.skip("DATABASE_URL is not configured.")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:
        pytest.skip(f"PostgreSQL database is not reachable: {exc}")


def test_seed_is_idempotent_in_postgres(db_available):
    with SessionLocal() as session:
        first = seed_database(session, DATA_DIR)
        second = seed_database(session, DATA_DIR)

    assert first["db_restaurants"] == 120
    assert first["db_dishes"] == 3000
    assert first["db_dish_allergens"] == 3133
    assert second["db_restaurants"] == 120
    assert second["db_dishes"] == 3000
    assert second["db_dish_allergens"] == 3133


def test_original_ids_and_relationships_preserved(db_available):
    with SessionLocal() as session:
        r001 = session.get(Restaurant, "R001")
        assert r001 is not None
        assert len(r001.dishes) == 25

        d0003 = session.get(Dish, "D0003")
        assert d0003 is not None
        assert d0003.restaurant_id == "R001"
        assert d0003.allergens == ["gluten", "tree_nut"]

        d0013 = session.get(Dish, "D0013")
        assert d0013 is not None
        assert d0013.spice_level == 0

        # Both exact attribute duplicate dishes must remain preserved with distinct IDs.
        assert session.get(Dish, "D0763") is not None
        assert session.get(Dish, "D0774") is not None

        dish_count = session.scalar(select(func.count()).select_from(Dish))
        allergen_count = session.scalar(select(func.count()).select_from(DishAllergen))
        assert dish_count == 3000
        assert allergen_count == 3133


def test_four_diets_and_price_snapshots(db_available):
    with SessionLocal() as session:
        try:
            for diet in ("veg", "jain", "eggetarian", "nonveg"):
                u = User(
                    id=uuid.uuid4(),
                    email=f"test-{diet}-{uuid.uuid4().hex}@example.com",
                    password_hash="test-hash",
                    full_name=f"Test {diet}",
                )
                u.profile = UserProfile(diet=diet, allergens=[], city="Bengaluru")
                session.add(u)
            session.flush()

            # Verify invalid diet is rejected by DB CHECK constraint.
            bad_user = User(
                id=uuid.uuid4(),
                email=f"test-bad-{uuid.uuid4().hex}@example.com",
                password_hash="test-hash",
                full_name="Test Bad Diet",
            )
            bad_user.profile = UserProfile(diet="keto", allergens=[], city="Bengaluru")
            session.add(bad_user)
            with pytest.raises(IntegrityError):
                session.flush()
            session.rollback()

            # Verify cart and order price snapshot columns store historical menu prices.
            dish = session.get(Dish, "D0001")
            assert dish is not None
            user = User(
                id=uuid.uuid4(),
                email=f"snapshot-{uuid.uuid4().hex}@example.com",
                password_hash="test-hash",
                full_name="Snapshot User",
            )
            session.add(user)
            session.flush()

            cart = Cart(user_id=user.id, restaurant_id=dish.restaurant_id)
            session.add(cart)
            session.flush()
            cart_item = CartItem(
                cart_id=cart.id,
                dish_id=dish.id,
                quantity=2,
                unit_price_snapshot=dish.price,
            )
            session.add(cart_item)

            order = Order(
                user_id=user.id,
                restaurant_id=dish.restaurant_id,
                delivery_address_snapshot="Test Address",
                subtotal_amount=dish.price * 2,
                total_amount=dish.price * 2,
                eta_minutes=25,
            )
            session.add(order)
            session.flush()
            order_item = OrderItem(
                order_id=order.id,
                dish_id=dish.id,
                dish_name_snapshot=dish.name,
                unit_price_snapshot=dish.price,
                quantity=2,
                line_total=dish.price * 2,
            )
            session.add(order_item)
            session.flush()

            assert cart_item.unit_price_snapshot == dish.price
            assert order_item.unit_price_snapshot == dish.price
            assert order_item.line_total == dish.price * 2
        finally:
            session.rollback()
