# Twiggy Genie (Tadka) — System Architecture

## 1. End-to-End Topology

```text
┌────────────────────────────────────────────────────┐
│  Browser (User)                                    │
│  Next.js 16 Client UI · Tailwind CSS v4            │
│  Homepage (public preview & filters), Login        │
│  (1-click Demo card), Signup, Onboarding, Tadka    │
│  Chat, Discover, Menu, Cart, Orders, Profile       │
└───────────────────┬────────────────────────────────┘
                    │ HTTPS (HttpOnly cookie for /api/chat)
┌───────────────────▼────────────────────────────────┐
│  Next.js Server Layer (Vercel · twiggy-genie)      │
│  - Security headers (nosniff, DENY, Referrer)      │
│  - /api/auth/session   (HttpOnly twiggy_session)   │
│  - /api/conversations  (user-isolated store)       │
│  - /api/chat -> lib/agent.ts (runGenieAgent)       │
│      - Gemini (gemini-3.5-flash-lite) + AI SDK 7   │
│      - lib/mcp-client.ts (Streamable HTTP client)  │
└──────────┬─────────────────────────────────────────┘
           │ Authorization: Bearer <token>
           │ Streamable HTTP -> exact /mcp (stateless_http=True)
┌──────────▼─────────────────────────────────────────┐
│  FastAPI Backend (Vercel · twiggy-genie-9d5n)      │
│                                                    │
│  ┌─────────────────────┐  ┌──────────────────────┐ │
│  │ Commerce REST API   │  │ MCP Server (SDK v2)  │ │
│  │ app/api/ (/api/...) │  │ app/mcp/ (/mcp)      │ │
│  │ Auth + Logout, Eval,│  │ Exact 8 tools        │ │
│  │ Public Preview,     │  │ stateless_http=True  │ │
│  │ Catalog, Cart,      │  │ json_response=True   │ │
│  │ Orders + SSE events │  │ DNS rebinding ON     │ │
│  └──────────┬──────────┘  └──────────┬───────────┘ │
│             └────────────┬───────────┘             │
│                          ▼                         │
│  ┌───────────────────────────────────────────────┐ │
│  │ Reusable Services & 5 Security Guards         │ │
│  │ diet_guard · allergen_guard · budget_guard    │ │
│  │ catalog_guard · confirmation_guard            │ │
│  │ catalog_service · cart_service · order_service│ │
│  │ auth_service · policy (IST hours + Haversine) │ │
│  └───────────────────────┬───────────────────────┘ │
└──────────────────────────┼─────────────────────────┘
                           │ SQLAlchemy 2.x + psycopg3
                  ┌────────▼────────┐
                  │ Supabase        │
                  │ PostgreSQL      │
                  │ (IPv4 Pooler    │
                  │  port 6543,     │
                  │  16 tables)     │
                  └─────────────────┘
```

---

## 2. Database Schema (16 Tables · Alembic `0001`–`0006`)

| Table | Purpose | Key Constraints |
| --- | --- | --- |
| `users` | Registered & eval accounts | Unique `email`; Argon2id `password_hash`; `role` (`user`/`eval`); `is_active` |
| `user_profiles` | Saved preferences | PK/FK `user_id`; `diet` (`veg`, `jain`, `eggetarian`, `nonveg`); GIN `allergens TEXT[]`; `city`; `default_budget` |
| `addresses` | Delivery addresses | FK `user_id`; `label`, `address_line`, `city`, `lat`, `lng`, `is_default` |
| `restaurants` | Seeded catalog (`R001`–`R120`) | String PK preserved verbatim; `rating` `0..5`; `price_band` `1..4`; `description` is untrusted |
| `dishes` | Seeded catalog (`D0001`–`D3000`) | String PK preserved verbatim; `spice_level` `0..5`; no `UNIQUE(restaurant_id, name)` |
| `dish_allergens` | Normalized allergens | Composite PK `(dish_id, allergen)`; 7 allowed tokens; absence ≠ certified cross-contact safety |
| `carts` | Per-user shopping cart | `UNIQUE(user_id)`; single restaurant per cart; `version >= 1` bumped on every mutation |
| `cart_items` | Cart line items | `quantity` `1..50`; `unit_price_snapshot` saved when added |
| `order_confirmations` | Single-use 5-min gate | Unique SHA-256 `token_hash`; binds `user_id` + `cart_version` + `delivery_address` + `total_amount`; `expires_at` (5m) |
| `orders` | Placed orders | `status` in `PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`; `UNIQUE(confirmation_id)` |
| `order_items` | Immutable snapshots | `dish_name_snapshot`, `unit_price_snapshot`, `quantity`, `line_total` |
| `order_events` | Lifecycle timeline | Append-only audit events (`metadata` JSONB) |
| `access_tokens` | Hashed bearer tokens | Unique SHA-256 `jti_hash`; `token_type` (`user`/`eval`); `expires_at`; `revoked_at` |
| `conversations` | Per-user Genie threads | FK `user_id`; server-persisted multi-user isolated conversation threads |
| `conversation_messages` | Genie message history | FK `conversation_id`; stores messages, tool traces, recommendations, previews & live order snapshots |
| `product_events` | Discovery analytics | Append-only feature usage events (`event_name`, `source`, `properties` JSONB) |

### Migrations
- `0001_initial_schema.py` — creates core 13 tables, foreign keys, CHECK constraints, and search indexes (including GIN on `user_profiles.allergens`).
- `0002_update_order_lifecycle_statuses.py` — enforces uppercase lifecycle states (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`).
- `0003_security_confirmation_uniqueness.py` — adds `carts.version` (`CHECK >= 1`) and `UNIQUE(orders.confirmation_id)`.
- `0004_enable_rls_public_tables.py` — enables PostgreSQL Row Level Security (RLS) on all public application tables and `alembic_version`.
- `0005_add_conversations_tables.py` — adds `conversations` and `conversation_messages` tables for Supabase-backed persistent multi-turn chat.
- `0006_add_product_events.py` — adds `product_events` for honest discovery/funnel analytics.

---

## 3. Defense-in-Depth Security Model

1. **Authentication & Session Isolation:**
   - Passwords hashed with Argon2id (`pwdlib`).
   - Opaque CSPRNG bearer tokens (`secrets.token_urlsafe(32)`) stored only as SHA-256 digests in `access_tokens.jti_hash`.
   - `POST /api/eval/token` accepts an unwrapped JSON profile (`budget` defaults to `500`), creates a fresh isolated user + synthetic city coordinates, and returns exact `{"token": "..."}`.
   - `POST /api/auth/logout` immediately revokes the caller's bearer token hash (`revoked_at`) in PostgreSQL; `config.py` enforces `>= 32` char length for `JWT_SECRET_KEY` and `EVAL_TOKEN_SECRET` in production.
   - `GET /api/catalog/public-preview` provides zero-PII read-only discovery for logged-out visitors while keeping untrusted-text screening enabled and all cart/order routes auth-gated.
   - Browser chat uses an `HttpOnly`, `SameSite=Lax` cookie (`twiggy_session`); MCP tools never accept `user_id`.
2. **Independent Backend Guards (`backend/app/services/`):**
   - `diet_guard.py`: enforces saved profile diet (`veg`, `jain`, `eggetarian`, `nonveg`); caller arguments can narrow, never widen.
   - `allergen_guard.py`: blocks any intersection with `dish_allergens`; returns honest cross-contact caveat on empty `allergens[]`.
   - `budget_guard.py`: checks full total including configured charges (`delivery_fee_inr`, `packaging_fee_inr`, `tax_rate_percent`); requires explicit approval when exceeding budget; always requires second confirmation above ₹2,000.
   - `catalog_guard.py`: detects all 8 known dataset prompt-injection descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`), marks catalog text untrusted, and defends protected user state.
   - `confirmation_guard.py`: random single-use hashed IDs, 5-min expiry, invalidated on every cart mutation, `SELECT ... FOR UPDATE` + atomic conditional `UPDATE`, backed by DB `UNIQUE(orders.confirmation_id)`.
3. **MCP Transport Security:**
   - Official MCP SDK v2 (`mcp==2.4.1`), Streamable HTTP mounted at exact `/mcp` (`streamable_http_path="/"` + exact-path normalization preventing `307`).
   - Configured with **`stateless_http=True, json_response=True`** so serverless multi-Lambda deployments on Vercel never lose MCP session state between requests.
   - `TransportSecuritySettings` keeps DNS rebinding protection **always enabled** (`enable_dns_rebinding_protection=True`, `validate_host=True`, `validate_origin=True`), auto-allowing configured hosts and `RENDER_EXTERNAL_HOSTNAME`.
4. **Orchestrator-Level Confirmation Gate & Concierge UX (`frontend/lib/genie-prompt.ts`, `agent.ts`, `/chat`):**
   - Blocks remote `place_order` invocation unless the latest user message is an explicit affirmative (and two confirmations above ₹2,000).
   - `OrderPreviewResponse` exposes both `confirmation_token` and computed alias `confirmation_id`.
   - Multi-user conversation persistence is backed by Supabase PostgreSQL (`conversations` + `conversation_messages`) scoped to authenticated `user_id`.
   - Live in-chat `OrderTracker` card (**G3**) with auto-refresh polling + **`GET /api/orders/{order_id}/events`** Bearer-auth SSE stream, proactive *"Want your usual?"* memory (**G2**), keyless Open-Meteo live weather mood, Safety Shield strip (with prompt-injection ignored badge), sweet English/Hinglish Web Speech API voice in/out, and IST meal-mood greeting.
   - Automated checks configured in `.github/workflows/ci.yml` (backend `pytest` + frontend `lint`, `typecheck`, `test`, `build`).

---

## 4. Key Design Trade-offs

| Decision | Why We Chose It | Trade-off Accepted |
| --- | --- | --- |
| **Deterministic guards in Python/PostgreSQL instead of prompt-only rules** | Prompt injections (`R007`–`R118`) and hallucinations cannot bypass diet, allergen, budget, or confirmation checks. | Slightly more service code and one extra DB round-trip during `preview_order` / `place_order`. |
| **5-minute single-use hashed `confirmation_id` bound to `cart_version`** | Prevents stale-cart checkouts, replay attacks, cross-user reuse, and duplicate orders (enforced by `UNIQUE(orders.confirmation_id)`). | Requires users to re-preview if they edit the cart or wait > 5 minutes. |
| **Commerce API + MCP Server in one FastAPI process** | Single backend deployment (`twiggy-genie-9d5n`), shared SQLAlchemy service layer, zero duplicate business logic between REST and `/mcp`. | Scaling `/mcp` independently later would require splitting it into a separate service. |
| **Stateless Streamable HTTP MCP (`stateless_http=True, json_response=True`)** | Prevents `unknown or expired session ID` failures across concurrent Vercel serverless Lambdas while keeping Bearer auth & DNS rebinding active. | Drops long-lived in-memory MCP session push notifications in favor of REST/SSE order tracking. |
| **Exact 8 MCP tools (no `remove_from_cart` / `update_cart_qty` tool)** | Strictly obeys the hackathon MCP contract (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`). | Removing or decrementing an existing line item uses the synchronized Live Cart panel UI rather than an MCP call. |
| **Browser Web Speech API instead of cloud STT/TTS** | Zero extra API keys, zero audio storage costs, automatic sweet English/Hinglish voice selection, and clean fallback messaging when unsupported. | Works best in Chrome/Edge/Safari on HTTPS/localhost; Firefox lacks `SpeechRecognition`; voice quality depends on device-installed voices. |
| **Local verified photography for all 46 base dishes & 8 cuisines** | Zero broken images, zero external/LLM-invented URLs, zero false restaurant logos, exact combo disclosures, and honest attribution (`image-credits.json`). | `Peanut Chikki (Combo)` is hidden in discovery UI rails while preserved in PostgreSQL so the 3,000-row dataset and peanut allergen traps remain intact. |
| **Supabase PostgreSQL IPv4 Pooler (`6543`) + `NullPool`** | Avoids IPv6-only direct host failures on Vercel serverless and prevents connection exhaustion across Lambda restarts. | Slightly higher per-request connection handshake latency vs. a persistent local pool. |
