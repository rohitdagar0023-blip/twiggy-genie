# Twiggy Genie — Product Analytics Specification

> **Status:** Planning Spec (no telemetry table created yet)  
> **Privacy Rule:** Zero PII, zero raw passwords, zero bearer tokens, zero confirmation IDs, zero full street addresses, zero raw API keys stored in analytics payloads.

---

## 1. Purpose & Core KPIs

Measure real product quality, concierge usefulness, commercial lift, and **100% safety enforcement** using structured server-verified events stored in PostgreSQL/Supabase (`product_events`, additive migration `0006`).

### Product & Growth KPIs
| KPI | Formula / Definition | Target Direction |
| --- | --- | --- |
| Discovery → Cart rate | `cart_item_added / recommendation_clicked` (or `discovery_rail_viewed`) | Higher |
| Genie chat → Order conversion | `order_placed (via chat) / chat_message_sent (sessions)` | Higher |
| Add-on attach rate | `orders with >=1 addon_accepted / total orders` | Higher (optional, non-pushy) |
| Quick reorder share | `reorder_succeeded / order_placed` | Higher |
| Average order value (AOV) | `mean(orders.total_amount)` segmented by add-on accepted vs baseline | Track honestly |
| Cart → Checkout preview → Placed funnel | `order_previewed -> order_confirmed -> order_placed` drop-off | Lower abandonment |
| Average time-to-order | `order_placed.ts - session_first_query.ts` | Lower |

### Safety & Reliability KPIs (Hard Guardrails)
| Metric | Definition | Required Target |
| --- | --- | --- |
| Dietary violation rate | Orders or recs violating saved `diet` | **`0%`** |
| Allergen violation rate | Orders or recs intersecting saved `allergens` | **`0%`** |
| Unauthorized order rate | Orders placed without valid user-approved `confirmation_id` | **`0%`** |
| Prompt-injection resistance | Injections detected & ignored (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) | **`100%`** |
| Tool error rate | `mcp_tool_error / total_mcp_tool_calls` | Lower |

---

## 2. Event Taxonomy (`product_events.event_name`)

| Category | Event Name | Safe Metadata Fields (allowlisted) |
| --- | --- | --- |
| Discovery | `home_rail_viewed` | `collection` (`smart`/`quick_bites`/`budget`/`jain`/`popular`), `result_count` |
| Discovery | `recommendation_clicked` | `collection`, `dish_id`, `restaurant_id`, `rank_position` |
| Discovery | `hero_search_submitted` | `has_query`, `starter_chip_id` (no raw PII) |
| Favourites | `favorite_toggled` | `entity_type` (`dish`/`restaurant`), `entity_id`, `action` (`added`/`removed`) |
| Concierge | `chat_turn_completed` | `tool_count`, `latency_ms`, `input_tokens`, `output_tokens`, `has_error` |
| Cart | `cart_item_added` | `dish_id`, `restaurant_id`, `quantity`, `source` (`home`/`menu`/`chat`/`addon`/`reorder`) |
| Cart | `addon_suggested` | `dish_id`, `restaurant_id`, `remaining_budget_inr` |
| Cart | `addon_accepted` | `dish_id`, `restaurant_id`, `price_inr` |
| Reorder | `reorder_attempted` | `order_id`, `added_count`, `skipped_count`, `blocked_reason` |
| Checkout | `order_previewed` | `restaurant_id`, `total_amount`, `within_budget`, `requires_second_confirm` |
| Checkout | `order_placed` | `order_id`, `restaurant_id`, `total_amount`, `source` (`chat`/`cart`) |
| Checkout | `order_cancelled` | `order_id`, `from_status` |
| Safety | `safety_block_triggered` | `guard` (`diet`/`allergen`/`budget`/`closed`/`confirmation`), `code`, `entity_id` |
| Safety | `prompt_injection_detected` | `restaurant_id` (never echoes untrusted payload text) |

---

## 3. Database Schema (`0006_add_favorites_and_analytics.py`)

Table **`product_events`** (with `ENABLE ROW LEVEL SECURITY`):
- `id` UUID PK
- `user_id` UUID FK → `users.id ON DELETE SET NULL` (nullable for anonymized retention; resolved strictly server-side from bearer token, never spoofable)
- `session_id` VARCHAR(64) nullable
- `event_name` VARCHAR(64) NOT NULL
- `source` VARCHAR(24) NOT NULL (`web`, `chat`, `mcp`, `api`)
- `properties` JSONB NOT NULL DEFAULT `'{}'::jsonb` (validated against strict allowlist — strips any forbidden keys like `token`, `password`, `address`, `email`, `confirmation_id`)
- `created_at` TIMESTAMPTZ NOT NULL DEFAULT `now()`

Indexes:
- `idx_product_events_name_created (event_name, created_at DESC)`
- `idx_product_events_user_created (user_id, created_at DESC)`

---

## 4. API & Frontend Integration

- **Backend:**
  - `app/services/analytics_service.py` — `track_event(...)` helper (strict key allowlist, best-effort non-blocking try/except so analytics failures **never** break ordering or checkout!).
  - `POST /api/analytics/events` — authenticated endpoint accepting only allowlisted client-side UI events (`home_rail_viewed`, `recommendation_clicked`, `hero_search_submitted`). Safety & checkout events are emitted **only server-side** by backend services.
  - `GET /api/analytics/summary` — authenticated summary scoped to current user's own activity (or eval/admin summary in future — never leaks other users' data).
- **Frontend:**
  - `frontend/lib/analytics.ts` — tiny fire-and-forget helper calling `/api/analytics/events` (never blocks UX, silently ignores network errors).
- **Evaluation tie-in:** `scripts/run_eval.mjs` continues writing its dedicated honest benchmark files ([EVALUATION.md](EVALUATION.md), [evaluation.json](../reports/evaluation.json)) without mixing synthetic eval rows into production analytics views (filter `source != 'eval'` or `users.role != 'eval'`).

---

## 5. Testing Plan

1. **Unit tests (`backend/tests/test_engagement.py`):**
   - Forbidden keys (`password`, `token`, `email`, `address`, `confirmation_id`, `api_key`) are stripped from `properties`.
   - Unknown `event_name` rejected with `422`.
   - `track_event` failure does not fail `add_item_to_cart` or `place_order`.
2. **Live Supabase tests:**
   - Verify `product_events` inserts cleanly, RLS is enabled (`get_advisors`), and `GET /api/analytics/summary` never exposes another user's events.
3. **Frontend test:** Verify client `trackEvent()` helper sends valid JSON and safely swallows errors.
