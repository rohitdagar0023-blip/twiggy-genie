# Twiggy Genie — Backend Improvements Specification

> **Status:** Planning Spec (no backend code modified yet)  
> **Architecture Preserved:** FastAPI + SQLAlchemy 2.x + Alembic + Supabase PostgreSQL 17 + Official MCP Python SDK v2 (`/mcp`, **exact 8 tools**).

---

## 1. Constraints Preserved

- All **13** original tables + **2** conversation tables (`0005`) remain untouched.
- Original Alembic migrations `0001`–`0005` are never edited; new schema goes in **`0006_add_favorites_and_analytics.py`** with `ENABLE ROW LEVEL SECURITY` on every new table.
- Original dataset IDs (`R001`–`R120`, `D0001`–`D3000`) and `backend/data/*` stay completely unchanged.
- Exact 8 MCP tool names and schemas stay backward-compatible.
- All 5 security guards (`diet_guard.py`, `allergen_guard.py`, `budget_guard.py`, `catalog_guard.py`, `confirmation_guard.py`) remain the single source of truth for safety.

---

## 2. Two-Stage Recommendation Engine (`app/services/recommendation_service.py` — new)

### Stage 1: Hard Feasibility & Safety Filters (SQL + Guards)
Applied unconditionally using the authenticated `user_id`'s saved `user_profiles`:
1. `city == profile.city` (or explicit valid city filter).
2. Restaurant **currently orderable**: `is_open = True` AND current `Asia/Kolkata` time within `open_hours` (handling overnight `18:00-02:00` windows via existing `evaluate_restaurant_availability()`).
3. Diet enforced via `diet_guard.py` (`veg`, `jain`, `eggetarian`, `nonveg`).
4. Allergens excluded via `allergen_guard.py` (`NOT EXISTS` intersection with `dish_allergens`; empty `allergens[]` still carries `EMPTY_ALLERGEN_NOTICE`).
5. Optional `max_price` (for Budget Meals) and `max_eta_minutes` (Haversine travel + `prep_minutes`, for Quick Bites).

### Stage 2: Deterministic Ranking & Diversity Selection
Score each eligible candidate `0.0..1.0` using normalized dataset attributes (transparent & reproducible — zero black-box hallucination):

```text
score =
  0.30 * rating_norm             # (dish.rating / 5.0) * 0.7 + (rest.rating / 5.0) * 0.3
+ 0.25 * preference_match        # boosts past ordered cuisine/restaurant, mild/preferred spice, jain_friendly match
+ 0.20 * eta_norm                # faster Haversine ETA scores higher
+ 0.15 * price_value_norm        # lower price relative to user default_budget scores higher
+ 0.10 * novelty_variety_bonus   # slightly favors cuisine/restaurant not yet chosen in top results
```

Diversity selection:
- Deduplicate identical `(restaurant_id, lower(trim(name)))` variants (solves the dataset's `739` duplicate name groups!).
- Return **`3–5` diverse picks** (cap max `1` dish per base dish name and prefer distinct restaurants across slots when enough candidates exist).
- Attach **grounded `reasons: list[str]`** derived strictly from real values (e.g., `["Rated 4.8", "22 min ETA", "Under your ₹500 budget", "Jain-friendly"]`).

### New Endpoint (`app/api/discovery.py` — new)
- `GET /api/recommendations?collection=smart|quick_bites|budget|jain|popular&limit=5`
  - `smart`: full multi-factor ranking + diversity (`3–5` dishes)
  - `quick_bites`: open-now, ETA-prioritized (`<= 30 min` preferred)
  - `budget`: open-now, `price <= min(200, max(150, default_budget * 0.5))`
  - `jain`: open-now, `veg` + `jain_friendly=true` + user allergens excluded
  - `popular`: open-now top-rated restaurants & signature dishes in user's city

---

## 3. Optional Cart Add-Ons & Affordable Combos (`app/services/upsell_service.py` — new)

- `GET /api/cart/suggestions?limit=3`:
  - Returns **empty list** if cart is empty or restaurant is currently closed.
  - Strictly queries **same `restaurant_id`** as the active cart (single-restaurant cart rule).
  - Excludes `dish_id`s already in the cart and identical base dish names already in the cart.
  - Enforces user's `diet` and `allergens` via `diet_guard` & `allergen_guard`.
  - Ranks by: fits within remaining budget headroom (`default_budget - current_subtotal`), low price (`<= ₹220`), high rating, and category contrast (e.g., if cart has main course → prefer `Desserts`/`(Combo)`/side; never invent combo discounts!).
- Also returns **`combos`** field: pairs of real menu items (or existing `(Combo)`-named dishes in the dataset) whose **actual sum of dataset prices** fits under the user's budget — **zero fabricated discount math**.

---

## 4. Quick Reorder (`POST /api/orders/{order_id}/reorder` in `app/api/orders.py`)

- Ownership check: order must belong to `principal.user_id` (`404` otherwise).
- Calls existing `add_item_to_cart(...)` for every `order_item` (preserving `replace_cart=true` option).
- **Never** bypasses safety checks:
  - If restaurant is now closed → returns structured `409`/`400` explanation (does not modify cart).
  - If user changed `diet` or `allergens` since the past order → skips blocked dishes and returns a `skipped_items[]` array explaining why each dish was blocked.
  - Uses **current live menu price** as the new `unit_price_snapshot` and reports any `price_changed` notices transparently.

---

## 5. Favourites & Additive Migration `0006`

New table **`favorites`** in `backend/alembic/versions/0006_add_favorites_and_analytics.py` (with `ENABLE ROW LEVEL SECURITY`):
- `id` UUID PK
- `user_id` UUID FK → `users.id ON DELETE CASCADE`
- `entity_type` VARCHAR(16) `CHECK IN ('dish', 'restaurant')`
- `entity_id` VARCHAR(16) NOT NULL (stores original `D0001` or `R001` ID)
- `created_at` TIMESTAMPTZ DEFAULT `now()`
- `UNIQUE(user_id, entity_type, entity_id)` + index `(user_id, entity_type, created_at DESC)`

New endpoints (`app/api/favorites.py` — new):
- `GET /api/favorites` — returns hydrated safe dish/restaurant cards (enforcing current diet/allergen flags & open status!)
- `POST /api/favorites` — validates `entity_id` exists in `dishes`/`restaurants` before saving
- `DELETE /api/favorites/{entity_type}/{entity_id}` — owner-scoped delete

*(Also in `0006`: `product_events` table specified in [PRODUCT_ANALYTICS.md](PRODUCT_ANALYTICS.md).)*

---

## 6. Genuine User Preference Signals (Read-Only Suggestion)

- **Never** silently mutate `user_profiles.diet`, `user_profiles.allergens`, or `user_profiles.default_budget`.
- `recommendation_service.py` reads **past ordered cuisines/restaurants** (from `orders` owned by `user_id`) and **favourites** (from `favorites`) strictly as **soft ranking boosts** inside Stage 2 *after* all Stage 1 hard safety filters pass.

---

## 7. Files Involved (Phase 1)

- **New:**
  - `backend/app/models/engagement.py` (`Favorite`, `ProductEvent`)
  - `backend/alembic/versions/0006_add_favorites_and_analytics.py`
  - `backend/app/schemas/engagement.py`
  - `backend/app/services/recommendation_service.py`
  - `backend/app/services/upsell_service.py`
  - `backend/app/services/favorite_service.py`
  - `backend/app/services/analytics_service.py`
  - `backend/app/api/discovery.py`
  - `backend/app/api/favorites.py`
  - `backend/app/api/analytics.py`
  - `backend/tests/test_recommendations.py`
  - `backend/tests/test_engagement.py`
- **Modified:**
  - `backend/app/models/__init__.py` (export `Favorite`, `ProductEvent`)
  - `backend/app/api/orders.py` (add `POST /api/orders/{order_id}/reorder`)
  - `backend/app/api/cart.py` (add `GET /api/cart/suggestions`)
  - `backend/app/api/router.py` (mount `discovery`, `favorites`, `analytics` routers)

## 8. Testing Plan

1. **Unit tests:** deterministic ranking formula, duplicate-name dedup, diversity cap, grounded reason strings (no invented claims), empty-cart add-on behavior, combo sum math = exact sum of real prices.
2. **Safety tests:** verify `recommendation_service` and `upsell_service` produce **0** diet/allergen/closed-restaurant violations across all 4 diets and all 7 allergens (incl. empty `allergens[]` notice).
3. **Live Supabase tests:** `alembic upgrade head` (`0005` → `0006`), RLS check via `get_advisors`, favorites CRUD + cross-user isolation, reorder with changed diet/allergen skipping blocked items, reorder from closed restaurant failing safely.
4. **Regression check:** all existing `62` pytest tests continue passing (`0` skipped, `0` failed) and MCP still registers exact `8` tools.
