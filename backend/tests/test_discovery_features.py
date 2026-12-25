"""Tests for Quick Bites, Budget Meals, Smart Combos, Cart Add-ons, Reorder, Smart Picks & Analytics."""

from __future__ import annotations

from collections import Counter
import os
import uuid

from pydantic import ValidationError
import pytest

from app.models import Dish, DishAllergen, Restaurant
from app.schemas.commerce import DishResponse
from app.schemas.engagement import TrackEventRequest
from app.services.analytics_service import sanitize_event_properties
from app.services.recommendation_service import score_and_select_recommendations
from app.services.upsell_service import build_smart_combos_from_dishes


def _make_candidate(
    dish_id: str,
    rest_id: str,
    rest_name: str,
    cuisine: str,
    name: str,
    price: int,
    prep: int,
    eta: int,
    rating: float,
    veg_type: str = "veg",
    jain: bool = False,
    allergens: list[str] | None = None,
) -> tuple[Dish, Restaurant, DishResponse]:
    rest = Restaurant(
        id=rest_id,
        name=rest_name,
        city="Bengaluru",
        cuisine=cuisine,
        description="Clean menu",
        lat=12.97,
        lng=77.64,
        rating=4.5,
        open_hours="10:00-23:00",
        is_open=True,
        price_band=2,
    )
    dish = Dish(
        id=dish_id,
        restaurant_id=rest_id,
        name=name,
        veg_type=veg_type,
        jain_friendly=jain,
        spice_level=2,
        price=price,
        prep_minutes=prep,
        rating=rating,
    )
    dish.allergen_rows = [DishAllergen(dish_id=dish_id, allergen=a) for a in (allergens or [])]
    resp = DishResponse(
        id=dish_id,
        restaurant_id=rest_id,
        restaurant_name=rest_name,
        city="Bengaluru",
        cuisine=cuisine,
        restaurant_is_currently_open=True,
        name=name,
        veg_type=veg_type,  # type: ignore[arg-type]
        jain_friendly=jain,
        spice_level=2,
        allergens=allergens or [],
        allergen_notice=None if allergens else "No listed allergens.",
        price=price,
        prep_minutes=prep,
        rating=rating,
        distance_km=2.0,
        eta_minutes=eta,
    )
    return dish, rest, resp


# ---------------------------------------------------------------------------
# Unit tests (no DB required)
# ---------------------------------------------------------------------------


def test_quick_bites_ranks_by_shorter_prep_and_travel_time():
    slow = _make_candidate("D9001", "R001", "Slow Kitchen", "North Indian", "Dal Makhani", 200, 30, 45, 4.9)
    fast = _make_candidate("D9002", "R002", "Quick Kitchen", "South Indian", "Idli Sambar", 200, 10, 18, 4.2)

    items = score_and_select_recommendations(
        [slow, fast],
        collection="quick_bites",
        user_budget=500,
        budget_cap=None,
        cuisine_affinities=Counter(),
        restaurant_affinities=Counter(),
        limit=2,
    )
    assert [i.dish.id for i in items] == ["D9002", "D9001"]
    assert any("18 min ETA" in r for r in items[0].reasons)


def test_budget_meals_and_smart_picks_affinity_and_dedup():
    dup_a = _make_candidate("D9010", "R001", "South Spot", "South Indian", "Masala Dosa", 180, 15, 25, 4.7)
    dup_b = _make_candidate("D9011", "R001", "South Spot", "South Indian", "Masala Dosa", 190, 15, 25, 4.6)
    other = _make_candidate("D9012", "R002", "North Spot", "North Indian", "Jeera Rice", 120, 15, 25, 4.5, jain=True)

    budget_items = score_and_select_recommendations(
        [dup_a, dup_b, other],
        collection="budget",
        user_budget=500,
        budget_cap=200,
        cuisine_affinities=Counter(),
        restaurant_affinities=Counter(),
        limit=5,
    )
    assert len(budget_items) == 2  # duplicate removed
    assert budget_items[0].dish.id == "D9012"  # lower price ranks first in budget

    smart_items = score_and_select_recommendations(
        [dup_a, other],
        collection="smart",
        user_budget=500,
        budget_cap=500,
        cuisine_affinities=Counter({"South Indian": 3}),
        restaurant_affinities=Counter({"R001": 2}),
        limit=5,
    )
    assert smart_items[0].dish.id == "D9010"
    assert any("Matches your South Indian history" in r for r in smart_items[0].reasons)


def test_smart_combos_exact_combined_price_eta_and_zero_fake_discount():
    d1 = _make_candidate("D9101", "R001", "Combo Cafe", "South Indian", "Masala Dosa", 180, 15, 25, 4.8)
    d2 = _make_candidate("D9102", "R001", "Combo Cafe", "South Indian", "Idli Sambar", 120, 10, 20, 4.4)
    d3 = _make_candidate("D9103", "R001", "Combo Cafe", "South Indian", "Masala Dosa (Large)", 240, 18, 28, 4.5)

    combos = build_smart_combos_from_dishes([d1, d2, d3], budget_cap=400, limit=4)
    assert len(combos) == 1
    c = combos[0]
    assert c.combined_price == 180 + 120  # exact sum, zero invented discount
    # travel_min = 25 - 15 = 10 -> max(15, 10) + 10 = 25
    assert c.eta_minutes == 25
    assert c.within_budget is True

    # Budget too tight filters combo out
    assert build_smart_combos_from_dishes([d1, d2], budget_cap=250, limit=4) == []


def test_analytics_sanitization_and_schema_allowlist():
    cleaned = sanitize_event_properties(
        {
            "collection": "quick_bites",
            "dish_id": "D0001",
            "price_inr": 180,
            "password": "secret",
            "token": "abc",
            "api_key": "xyz",
            "confirmation_id": "conf-123",
            "email": "user@example.com",
            "address": "12 MG Road",
            "arbitrary_pii": "should_drop",
        }
    )
    assert cleaned == {"collection": "quick_bites", "dish_id": "D0001", "price_inr": 180}

    with pytest.raises(ValidationError):
        TrackEventRequest(event_name="unlisted_event")  # type: ignore[arg-type]


# ---------------------------------------------------------------------------
# Live Supabase PostgreSQL integration tests
# ---------------------------------------------------------------------------


@pytest.mark.skipif(not os.getenv("DATABASE_URL"), reason="DATABASE_URL not set")
def test_discovery_combos_addons_reorder_and_analytics_live_db():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        # User 1: veg, peanut-free, Bengaluru, budget 600
        tok1 = client.post(
            "/api/eval/token",
            json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 600},
        ).json()["token"]
        h1 = {"Authorization": f"Bearer {tok1}"}

        # User 2: separate isolated account
        tok2 = client.post(
            "/api/eval/token",
            json={"diet": "nonveg", "allergens": [], "city": "Mumbai", "budget": 800},
        ).json()["token"]
        h2 = {"Authorization": f"Bearer {tok2}"}

        # 1. Quick Bites, Budget Meals, Smart Picks, Jain
        for col in ("smart", "quick_bites", "budget", "jain", "popular"):
            r = client.get(f"/api/recommendations?collection={col}&limit=5", headers=h1)
            assert r.status_code == 200, f"{col} failed: {r.text}"
            body = r.json()
            for item in body["items"]:
                d = item["dish"]
                assert d["veg_type"] == "veg"
                assert "peanut" not in d["allergens"]
                assert d["restaurant_is_currently_open"] is True
                if col == "jain":
                    assert d["jain_friendly"] is True
                if col == "budget" and body["budget_cap_inr"] is not None:
                    assert d["price"] <= body["budget_cap_inr"]

        # 2. Smart Combos (exact summed prices, zero invented discounts)
        rc = client.get("/api/combos?limit=3", headers=h1)
        assert rc.status_code == 200
        for combo in rc.json()["items"]:
            assert len(combo["items"]) == 2
            assert combo["combined_price"] == sum(i["price"] for i in combo["items"])
            for d in combo["items"]:
                assert d["veg_type"] == "veg"
                assert "peanut" not in d["allergens"]

        # 3. Pick a real open safe dish and add to cart
        smart_items = client.get("/api/recommendations?collection=smart&limit=3", headers=h1).json()["items"]
        assert len(smart_items) >= 1
        chosen = smart_items[0]["dish"]
        add = client.post("/api/cart/items", json={"dish_id": chosen["id"], "quantity": 1}, headers=h1)
        assert add.status_code == 201

        # 4. Complement Your Cart (optional, never auto-added)
        sug = client.get("/api/cart/suggestions?limit=3", headers=h1)
        assert sug.status_code == 200
        sug_body = sug.json()
        assert sug_body["restaurant_id"] == chosen["restaurant_id"]
        for s in sug_body["items"]:
            assert s["dish"]["id"] != chosen["id"]
            assert s["dish"]["restaurant_id"] == chosen["restaurant_id"]
            assert "peanut" not in s["dish"]["allergens"]
        # Verify cart was NOT auto-modified
        cart_now = client.get("/api/cart", headers=h1).json()
        assert cart_now["item_count"] == 1

        # 5. Place order then Reorder safely
        preview = client.post("/api/orders/preview", json={}, headers=h1).json()
        placed = client.post(
            "/api/orders",
            json={"confirmation_token": preview["confirmation_token"], "confirmed": True},
            headers=h1,
        )
        assert placed.status_code == 201
        order_id = placed.json()["id"]

        # Cross-user reorder blocked
        assert client.post(f"/api/orders/{order_id}/reorder", headers=h2).status_code == 404

        # Same-user reorder succeeds
        reordered = client.post(f"/api/orders/{order_id}/reorder", headers=h1)
        assert reordered.status_code == 200
        assert reordered.json()["added_count"] == 1

        # 6. Analytics tracking & user isolation
        ev = client.post(
            "/api/analytics/events",
            json={
                "event_name": "recommendation_clicked",
                "source": "web",
                "properties": {"dish_id": chosen["id"], "password": "must-be-stripped"},
            },
            headers=h1,
        )
        assert ev.status_code == 202
        s1 = client.get("/api/analytics/summary", headers=h1).json()
        s2 = client.get("/api/analytics/summary", headers=h2).json()
        assert s1["counts_by_event"].get("recommendation_clicked", 0) >= 1
        assert s2["counts_by_event"].get("recommendation_clicked", 0) == 0

        # Ensure invalid event rejected cleanly
        assert (
            client.post(
                "/api/analytics/events",
                json={"event_name": "fake_event"},
                headers=h1,
            ).status_code
            == 422
        )

        # Clean up unused random cart item
        _ = uuid.uuid4()
