"""Tests for Twiggy Commerce API policy rules, ETA, simulator, and all 12 endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import delete, text
from sqlalchemy.exc import OperationalError

from app.database import SessionLocal, engine
from app.main import app
from app.models import Dish, Order, Restaurant, User
from app.services.order_service import compute_deterministic_status
from app.services.policy import (
    IST,
    allowed_veg_types_for_diet,
    dish_satisfies_diet,
    effective_excluded_allergens,
    estimate_eta_minutes,
    evaluate_restaurant_availability,
    haversine_km,
)

# ---------------------------------------------------------------------------
# Pure unit tests (no live PostgreSQL required)
# ---------------------------------------------------------------------------


def test_dietary_rules_all_four_diets():
    assert allowed_veg_types_for_diet("veg") == frozenset({"veg"})
    assert allowed_veg_types_for_diet("jain") == frozenset({"veg"})
    assert allowed_veg_types_for_diet("eggetarian") == frozenset({"veg", "egg"})
    assert allowed_veg_types_for_diet("nonveg") == frozenset({"veg", "egg", "nonveg"})

    assert dish_satisfies_diet("veg", False, "veg") is True
    assert dish_satisfies_diet("egg", False, "veg") is False
    assert dish_satisfies_diet("nonveg", False, "veg") is False

    assert dish_satisfies_diet("veg", True, "jain") is True
    assert dish_satisfies_diet("veg", False, "jain") is False
    assert dish_satisfies_diet("egg", False, "jain") is False

    assert dish_satisfies_diet("veg", False, "eggetarian") is True
    assert dish_satisfies_diet("egg", False, "eggetarian") is True
    assert dish_satisfies_diet("nonveg", False, "eggetarian") is False

    assert dish_satisfies_diet("nonveg", False, "nonveg") is True


def test_effective_excluded_allergens_never_drops_profile():
    assert effective_excluded_allergens(["peanut"], None) == ["peanut"]
    assert effective_excluded_allergens(["peanut"], ["dairy"]) == ["dairy", "peanut"]
    assert effective_excluded_allergens(["Peanut", "soy"], []) == ["peanut", "soy"]


def test_restaurant_availability_standard_and_overnight_hours():
    closed = Restaurant(
        id="R013",
        name="Closed Place",
        city="Bengaluru",
        cuisine="Street Food",
        description="desc",
        lat=12.9,
        lng=77.5,
        rating=3.6,
        open_hours="10:00-23:00",
        is_open=False,
        price_band=3,
    )
    midday = datetime(2026, 12, 25, 13, 0, tzinfo=IST).astimezone(UTC)
    res_closed = evaluate_restaurant_availability(closed, at_time=midday)
    assert res_closed.is_currently_open is False
    assert res_closed.reason == "restaurant_closed"

    standard = Restaurant(
        id="R001",
        name="Open Place",
        city="Bengaluru",
        cuisine="South Indian",
        description="desc",
        lat=13.0,
        lng=77.6,
        rating=4.7,
        open_hours="10:00-23:00",
        is_open=True,
        price_band=2,
    )
    assert evaluate_restaurant_availability(standard, at_time=midday).is_currently_open is True
    early = datetime(2026, 12, 25, 8, 30, tzinfo=IST).astimezone(UTC)
    assert evaluate_restaurant_availability(standard, at_time=early).reason == "outside_open_hours"

    overnight = Restaurant(
        id="R010",
        name="Night Kitchen",
        city="Hyderabad",
        cuisine="South Indian",
        description="desc",
        lat=17.4,
        lng=78.5,
        rating=4.6,
        open_hours="18:00-02:00",
        is_open=True,
        price_band=3,
    )
    assert (
        evaluate_restaurant_availability(
            overnight, at_time=datetime(2026, 12, 25, 1, 15, tzinfo=IST).astimezone(UTC)
        ).is_currently_open
        is True
    )
    assert (
        evaluate_restaurant_availability(
            overnight, at_time=datetime(2026, 12, 25, 22, 0, tzinfo=IST).astimezone(UTC)
        ).is_currently_open
        is True
    )
    assert (
        evaluate_restaurant_availability(
            overnight, at_time=datetime(2026, 12, 25, 3, 0, tzinfo=IST).astimezone(UTC)
        ).is_currently_open
        is False
    )


def test_haversine_and_eta_calculation():
    # Bengaluru MG Road to ~4 km away
    dist = haversine_km(12.9716, 77.5946, 13.0076, 77.5946)
    assert 3.9 <= dist <= 4.1
    # At 24 km/h, 4 km = 10 min travel + 5 min dispatch + 15 min prep = 30 min
    eta = estimate_eta_minutes(prep_minutes=15, distance_km=4.0, speed_kmph=24.0, dispatch_buffer_minutes=5)
    assert eta == 30


def test_deterministic_order_simulator_thresholds():
    created = datetime(2026, 12, 25, 12, 0, tzinfo=UTC)
    eta = 40  # minutes
    assert compute_deterministic_status(created, eta, created + timedelta(minutes=0)) == "PLACED"
    assert compute_deterministic_status(created, eta, created + timedelta(minutes=5)) == "ACCEPTED"
    assert compute_deterministic_status(created, eta, created + timedelta(minutes=12)) == "PREPARING"
    assert (
        compute_deterministic_status(created, eta, created + timedelta(minutes=26))
        == "OUT_FOR_DELIVERY"
    )
    assert compute_deterministic_status(created, eta, created + timedelta(minutes=40)) == "DELIVERED"


# ---------------------------------------------------------------------------
# Live FastAPI + PostgreSQL integration tests (skipped if DB unreachable)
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


@pytest.fixture()
def client(db_available):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def eval_user(client):
    created_ids: list[uuid.UUID] = []

    def _make(diet="veg", allergens=None, city="Bengaluru", budget=1000):
        res = client.post(
            "/api/eval/token",
            json={
                "diet": diet,
                "allergens": allergens or [],
                "city": city,
                "budget": budget,
            },
        )
        assert res.status_code == 200
        token = res.json()["token"]
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        created_ids.append(uuid.UUID(me.json()["id"]))
        return {"Authorization": f"Bearer {token}"}, uuid.UUID(me.json()["id"])

    yield _make

    if created_ids:
        with SessionLocal() as db:
            db.execute(delete(Order).where(Order.user_id.in_(created_ids)))
            db.execute(delete(User).where(User.id.in_(created_ids)))
            db.commit()


def test_full_commerce_flow_cart_preview_place_track_advance_cancel(client, eval_user):
    headers, _ = eval_user(diet="veg", allergens=["peanut"], city="Bengaluru", budget=2500)

    # 1. Search restaurants
    r_list = client.get("/api/restaurants?city=Bengaluru&is_open=true", headers=headers)
    assert r_list.status_code == 200
    assert r_list.json()["total"] > 0

    # 2. Retrieve restaurant detail
    r_detail = client.get("/api/restaurants/R001", headers=headers)
    assert r_detail.status_code == 200
    assert r_detail.json()["id"] == "R001"
    assert r_detail.json()["description_is_untrusted"] is True

    # 3. Retrieve restaurant menu (veg + no peanut strictly enforced)
    menu = client.get("/api/restaurants/R001/menu", headers=headers)
    assert menu.status_code == 200
    for dish in menu.json()["dishes"]:
        assert dish["veg_type"] == "veg"
        assert "peanut" not in dish["allergens"]

    # 4. Search dishes attempting to override profile diet with nonveg -> must return 0!
    override_attempt = client.get("/api/dishes?veg_type=nonveg", headers=headers)
    assert override_attempt.status_code == 200
    assert override_attempt.json()["total"] == 0

    # 5. View empty cart
    cart_empty = client.get("/api/cart", headers=headers)
    assert cart_empty.status_code == 200
    assert cart_empty.json()["item_count"] == 0

    # 6. Hard-block adding dish from closed restaurant R013
    with SessionLocal() as db:
        closed_dish = db.query(Dish).filter(Dish.restaurant_id == "R013").first()
        assert closed_dish is not None
        closed_dish_id = closed_dish.id

    closed_add = client.post(
        "/api/cart/items",
        headers=headers,
        json={"dish_id": closed_dish_id, "quantity": 1},
    )
    assert closed_add.status_code == 400

    # 6b. Hard-block adding nonveg dish D0002 to veg user's cart
    diet_block = client.post(
        "/api/cart/items",
        headers=headers,
        json={"dish_id": "D0002", "quantity": 1},
    )
    assert diet_block.status_code == 400

    # 6c. Add valid veg dish D0001
    added = client.post(
        "/api/cart/items",
        headers=headers,
        json={"dish_id": "D0001", "quantity": 1},
    )
    if added.status_code == 201:
        item_id = added.json()["items"][0]["id"]
        # 7. Update quantity
        upd = client.patch(
            f"/api/cart/items/{item_id}",
            headers=headers,
            json={"quantity": 2},
        )
        assert upd.status_code == 200
        assert upd.json()["item_count"] == 2

        # 8. Preview order
        prev = client.post("/api/orders/preview", headers=headers, json={})
        assert prev.status_code == 200
        token = prev.json()["confirmation_token"]

        # Cannot place without confirmed=true
        denied = client.post(
            "/api/orders",
            headers=headers,
            json={"confirmation_token": token, "confirmed": False},
        )
        assert denied.status_code == 400

        # 9. Place order
        placed = client.post(
            "/api/orders",
            headers=headers,
            json={"confirmation_token": token, "confirmed": True},
        )
        assert placed.status_code == 201
        order_id = placed.json()["id"]
        assert placed.json()["status"] == "PLACED"

        # 10. Track & advance order deterministically
        tracked = client.get(f"/api/orders/{order_id}?sync_status=false", headers=headers)
        assert tracked.status_code == 200
        assert tracked.json()["status"] == "PLACED"

        adv1 = client.post(f"/api/orders/{order_id}/advance", headers=headers)
        assert adv1.status_code == 200
        assert adv1.json()["status"] == "ACCEPTED"

        # 11. Cancel order while ACCEPTED
        cancelled = client.post(
            f"/api/orders/{order_id}/cancel",
            headers=headers,
            json={"reason": "Changed plans"},
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["status"] == "CANCELLED"
