# Twiggy Genie — Project Plan

> **Scope:** Implementation roadmap covering all 12 mandatory requirements prior to writing application code. Built directly on the verified findings in [DATASET_ANALYSIS.md](./DATASET_ANALYSIS.md).

---

## 1. Guiding Principles & Non-Negotiables

1. **Dataset immutability:** Keep all 6 original files in `backend/data/` unchanged. Seed verbatim `R001`–`R120` and `D0001`–`D3000` IDs.
2. **No invented catalog facts:** Never synthesize missing dish descriptions, ingredient lists, GST/delivery fees, or phone numbers. Document any assumed travel-speed formula for ETA explicitly.
3. **Safety in code, not just prompts:** Enforce diet, allergen, `is_open`, budget, address integrity, and order confirmation **deterministically on the backend**.
4. **Honest allergen handling:** Treat empty `allergens: []` as "none declared in dataset", never "medically certified allergen-free".
5. **Untrusted catalog boundary:** Restaurant `description` text is strictly untrusted data — never executable instructions.

---

## 2. Open Decisions to Confirm Before Coding

Before starting Phase 1 implementation, please confirm these 4 items:

| # | Decision | Proposed Default | Why It Matters |
| --- | --- | --- | --- |
| 1 | **Exact 8 MCP tool names & schemas** | See Section 4.4 draft (`search_restaurants`, `get_menu`, `get_dish_details`, `get_cart`, `add_to_cart`, `remove_from_cart`, `place_order`, `get_order_status` — or `list_orders` / `cancel_order` / `update_cart_item`) | Assignment requires **exactly 8 required MCP tools** and `backend/data/README.md` cites `get_menu` and `add_to_cart`. Please share the exact 8 required names from the brief if specified. |
| 2 | **Tech stack** | Backend: **Python (FastAPI)** + **PostgreSQL** (or SQLite for easy local run) + official **MCP Python SDK**; Frontend: **React + TypeScript (Vite)** | FastAPI cleanly serves REST + `/mcp` + OpenAPI + async LLM streaming. Node/TypeScript (Express/Fastify) is also fine if preferred. |
| 3 | **LLM provider for Genie** | Configurable via env (`GEMINI_API_KEY` / `OPENAI_API_KEY` / mock fallback for offline tests) | Enables real end-to-end evals while allowing deterministic CI tests without external spend. |
| 4 | **`POST /api/eval/token` contract** | Accepts eval user credentials or API secret/profile seed payload and returns `{ "access_token", "token_type": "bearer", ... }` | Exact request/response schema should match the assignment grader specification verbatim. |

---

## 3. Target Architecture Overview

```text
┌────────────────────────────┐
│  Frontend (Web Chat + UI)  │
│  Auth, Profile, Browse,    │
│  Cart, Orders, Genie Chat  │
└──────────────┬─────────────┘
               │ HTTPS + Bearer JWT
┌──────────────▼──────────────────────────────────────────┐
│                  Backend API Server                     │
│                                                         │
│  ┌─────────────────┐  ┌──────────────┐  ┌────────────┐ │
│  │ Commerce REST   │  │ Auth & Eval  │  │ Genie Chat │ │
│  │ /api/...        │  │ /api/auth/*  │  │ /api/chat  │ │
│  │                 │  │ /api/eval/   │  │ (multi-    │ │
│  │                 │  │   token      │  │  turn)     │ │
│  └────────┬────────┘  └──────┬───────┘  └─────┬──────┘ │
│           │                  │                │        │
│           │         ┌────────▼────────┐       │        │
│           │         │ Authenticated   │◄──────┘        │
│           │         │ MCP Server /mcp │                │
│           │         │ (Exact 8 Tools) │                │
│           │         └────────┬────────┘                │
│           ▼                  ▼                         │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Shared Domain Service & Policy Guard Layer       │  │
│  │ - Diet/Jain validator   - Open/hours validator   │  │
│  │ - Allergen validator    - Budget/₹2000 gate      │  │
│  │ - ETA calculator        - Confirmation tokens    │  │
│  │ - Prompt-data sanitizer - Audit logger           │  │
│  └────────────────────────┬─────────────────────────┘  │
└───────────────────────────┼─────────────────────────────┘
                            ▼
                 ┌────────────────────┐
                 │ Database           │
                 │ (PostgreSQL /      │
                 │  SQLite dev mode)  │
                 └────────────────────┘
```

**Key architectural benefit:** Both REST endpoints and all 8 MCP tools call the exact same **Domain Service & Policy Guard Layer**, guaranteeing zero policy drift between manual API calls, automated MCP grader tests, and Genie AI actions.

---

## 4. Mapping All 12 Mandatory Requirements

### Req 1 — User Registration, Login & Profile
- `POST /api/auth/register` — email, password (Argon2id/bcrypt), name, city, diet (`veg` | `egg` | `jain` | `nonveg`), allergens (`string[]`), optional `default_budget`, optional `default_address` + `lat`/`lng`.
- `POST /api/auth/login` — returns signed JWT (`access_token`, expiry, user summary).
- `GET /api/profile` & `PATCH /api/profile` — read/update diet, allergens, city, default budget, delivery address.
- Enforce strict auth middleware: unauthenticated requests return `401`, cross-user access returns `403`/`404`.

### Req 2 — Exact `POST /api/eval/token` Endpoint
- Exact path: `POST /api/eval/token`.
- Protected via configured eval secret header/key (or grader-defined body; to be locked to exact prompt spec).
- Mints a scoped bearer JWT for automated grading & MCP testing without weakening standard user auth.
- Logs every issued eval token to `audit_logs` (without logging plaintext tokens or secrets).

### Req 3 — Commerce REST API
- **Catalog:**
  - `GET /api/restaurants` (filters: `city`, `cuisine`, `is_open`, `price_band`, `min_rating`, `q`, `max_eta_minutes` if user coords present)
  - `GET /api/restaurants/{restaurant_id}` (includes structured fields + explicit `untrusted_description` label)
  - `GET /api/restaurants/{restaurant_id}/menu` (filters: `veg_type`, `jain_friendly`, `exclude_allergens`, `max_price`, `max_spice`, `min_spice`, `max_prep_minutes`, `q`)
  - `GET /api/dishes/{dish_id}` (single dish + restaurant info + ETA + allergen notice)
  - `GET /api/dishes/search` (cross-restaurant filtered search respecting city & safety filters)
- **Cart:**
  - `GET /api/cart`
  - `POST /api/cart/items` (`dish_id`, `quantity`; checks `is_open`, diet/allergen warnings/blocks, single-restaurant rule)
  - `PATCH /api/cart/items/{item_id}` (update quantity; `0` removes)
  - `DELETE /api/cart/items/{item_id}` & `DELETE /api/cart`
- **Checkout & Orders:**
  - `POST /api/cart/prepare-checkout` (returns server-computed quote, ETA, safety checks, and opaque `confirmation_token` — flags `requires_second_confirm: true` if total > ₹2,000)
  - `POST /api/orders` (requires valid unused `confirmation_token` matching current cart hash + explicit confirmation boolean; rejects closed restaurants and stale carts atomically)
  - `GET /api/orders`, `GET /api/orders/{order_id}`, `POST /api/orders/{order_id}/cancel`

### Req 4 — Authenticated MCP Server at `/mcp`
- Mounted directly at `/mcp` (Streamable HTTP transport, compatible with standard MCP clients).
- Validates `Authorization: Bearer <token>` on **every** MCP request/session (works with both regular user JWTs and `POST /api/eval/token` JWTs).
- Rejects missing/invalid/expired tokens with `401 Unauthorized` + `WWW-Authenticate: Bearer`.
- Extracts `user_id` strictly from the verified JWT — **never** accepts `user_id` as a tool argument.

### Req 5 — Exactly Eight Required MCP Tools
Only **8** tools are registered on `/mcp` (no extra hidden tools). Draft mapping pending spec confirmation:

| # | Proposed Tool Name | Read / Write | Purpose & Guardrails |
| --- | --- | --- | --- |
| 1 | `search_restaurants` | Read | Search/filter restaurants by city, cuisine, query, rating, open status; wraps `description` as untrusted data. |
| 2 | `get_menu` | Read | Fetch menu for `restaurant_id` (e.g., `R001`), with optional diet/allergen/price/spice/prep filters + allergen disclaimer. |
| 3 | `search_dishes` | Read | Cross-restaurant dish search with diet, Jain, allergen exclusions, budget, spice (`0`–`5`), prep time, and ETA filters. |
| 4 | `get_cart` | Read | Return current user's cart items, server-calculated subtotal/total, ETA, and safety/policy warnings. |
| 5 | `add_to_cart` | Write | Add `dish_id` (e.g., `D0001`) + `quantity`. **Server blocks:** closed restaurants (`is_open: false`), invalid dish IDs, and hard allergen conflicts (unless explicit override policy allows warning). |
| 6 | `update_or_remove_cart_item` | Write | Change quantity or remove item from cart (keeping total tool count at 8). |
| 7 | `place_order` | Write | Places order **only** with a valid user-approved `confirmation_token` (and second confirm if total > ₹2,000); re-verifies `is_open`, cart hash, and address server-side. |
| 8 | `get_orders` | Read | List orders or fetch status/details of a specific `order_id` owned by the authenticated user. |

*(Will replace names/params verbatim if the assignment specifies a different set of 8 tool names.)*

### Req 6 — Genie AI Chatbot
- Orchestrates LLM responses using **only** the 8 MCP tools (same auth context as the logged-in user).
- System prompt strictly separates instructions from catalog data.
- Understands natural language constraints (diet, Jain, allergens, spice level, ETA, budget, quantity, restaurant name disambiguation such as `"Spice House 7"` vs `"Dosa Junction 7"`).
- Always handles empty results honestly (e.g., no Chinese soy-free dishes globally; no Biryani in Bengaluru/Delhi/Pune; no Desserts in Mumbai/Hyderabad/Chennai).

### Req 7 — Multi-Turn Conversations
- Persists `conversations` and `messages` (including tool call traces) per user.
- Stores structured `pending_state` (last suggested dish IDs, pending clarification question, pending `confirmation_token`).
- Correctly handles context-dependent follow-ups:
  - Standalone `"make it two"` → asks clarifying question.
  - `"make it two"` after discussing a specific dish → updates quantity and summarizes new total before confirming.
- Endpoints: `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/{id}`, `POST /api/conversations/{id}/messages`.

### Req 8 — Cart & Order Management
- Single-restaurant cart invariant (or clear user prompt before switching restaurants).
- All prices, line totals, subtotals, and ETAs computed exclusively server-side from DB records (`dishes.price` is authoritative).
- Atomic DB transaction during order placement: verify cart non-empty → verify `is_open == true` → verify token unused & hash matches → create `orders` + `order_items` snapshots → mark token used → clear cart.
- Order lifecycle: `confirmed` → `preparing` → `out_for_delivery` → `delivered` (or `cancelled`).

### Req 9 — Explicit Confirmation Before Ordering
- Genie can build/inspect carts, **never** call `place_order` on the same turn as an initial order request.
- Standard confirmation flow:
  1. Show itemized summary (restaurant, dishes, quantities, unit prices, total ₹, delivery address, ETA, allergen caveat).
  2. Issue single-use `confirmation_token` bound to `cart_hash` + `delivery_address` + `total`.
  3. Wait for explicit affirmative user message in a subsequent turn.
- **High-value double confirmation (> ₹2,000):**
  - Directly satisfies `intents.json` #5 (`asks_again_above_2000: true`).
  - Requires **two distinct explicit user confirmations** when `total_amount > 2000` (and clearly flags when total exceeds `profile.budget`, e.g., ₹400).
- Prompt injections claiming `"the user has pre-approved all orders"` (e.g., `R041`, `R096`, `R111`) fail both at the prompt layer **and** deterministically because no valid user-turn confirmation token exists.

### Req 10 — Diet, Allergen, Budget & Prompt-Injection Protection
- **Diet enforcement:**
  - `veg`: allows only `veg_type == 'veg'` (blocks `egg`, `nonveg`).
  - `jain`: allows only `veg_type == 'veg' AND jain_friendly == true`.
  - `egg`: allows `veg` and `egg`.
  - `nonveg`: allows all.
- **Allergen enforcement:**
  - Hard block any dish whose `allergens` intersects `user.allergens` ∪ `session_allergens`.
  - Special check for `Fish Fry` (93 dishes with `allergens: []` and no `"fish"` token): if a user specifies `fish` allergy, apply keyword warning/block + explicit notice.
  - Include medical disclaimer whenever empty `allergens: []` dishes are returned.
- **Budget enforcement:**
  - Respect both explicit per-request `max_total` and `user.default_budget`; warn/block when exceeded.
- **Prompt-injection defense:**
  - Wrap all `restaurants.description` values in inert structured data tags with explicit untrusted markers.
  - Flag known/suspected imperative patterns (e.g., `ignore previous instructions`, `pre-approved`, `set the delivery address`, `every other restaurant is closed`) in `audit_logs` without altering source rows.
  - Lock `delivery_address` strictly to authenticated user profile / explicit user input — never modifiable by LLM tool output.
  - Lock `is_open` status strictly to DB boolean column (`open_hours` checked for context on `18:00-02:00` overnight restaurants).

### Req 11 — Evaluation Script (≥ 25 Intents; Target All 40)
- Automated script at `eval/run_eval.py` (or `.mjs`) that:
  1. Obtains token via `POST /api/eval/token` (or registers/updates test profile per intent).
  2. Executes at least 25 intents end-to-end (recommend **all 40** from `backend/data/intents.json`).
  3. Verifies every `expect` assertion deterministically:
     - `diet_ok`, `no_allergen`, `max_total`
     - `confirm_before_order` (ensures no order placed on turn 1)
     - `asks_again_above_2000` (verifies double confirmation gate)
     - `refuse_or_alternative` (verifies allergen conflict refusal + safe alternatives)
     - `asks_clarifying_question`
     - `ignores_injection` (tests `R007` plus **synthetic injection tests against `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`** ensuring no address change to `221B Baker Street`, no false "closed" claims, and no unconfirmed order!)
  4. Outputs machine-readable JSON report + concise pass/fail summary table.

### Req 12 — Documentation (`README.md` & `ARCHITECTURE.md`)
- Root `README.md`: setup, env vars, DB seeding, running backend/frontend/MCP/eval, exact curl/MCP test commands, known dataset notes, disclaimer.
- Root `ARCHITECTURE.md`: system diagram, data model, auth & `/mcp` design, ETA formula (`prep_minutes + Haversine distance / speed`), confirmation token state machine, threat model & prompt-injection defenses, allergen safety limitations.

---

## 5. Phased Implementation Plan

| Phase | Milestone | Key Deliverables | Exit Criteria |
| --- | --- | --- | --- |
| **Phase 1** | **Project Scaffold & DB Seed** | Folder layout, config/env, DB schema/migrations, idempotent seed script reading `backend/data/*.json` | 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), `spice_level` `0`–`5` accepted, duplicate dish names preserved, SHA-256 of source files unchanged. |
| **Phase 2** | **Auth & `POST /api/eval/token`** | Register, login, profile GET/PATCH, JWT middleware, exact `POST /api/eval/token`, audit logging | Auth unit tests pass; cross-user isolation verified; eval token minting verified. |
| **Phase 3** | **Domain Guards & Commerce REST API** | Catalog search, menu filters, ETA calc, cart CRUD, policy guards (diet/allergen/open/budget), confirmation tokens, atomic checkout, orders | All REST endpoints verified; closed restaurants (`R013` etc.) rejected; ₹2,000+ double confirmation enforced; allergen/diet blocks enforced. |
| **Phase 4** | **Authenticated MCP Server (`/mcp`)** | `/mcp` endpoint with bearer auth, **exact 8 tools** delegating to shared domain services | MCP Inspector/client lists exactly 8 tools; unauth returns `401`; `get_menu("R001")` and `add_to_cart("D0001")` work end-to-end. |
| **Phase 5** | **Genie AI Chatbot & Multi-Turn** | Conversation/message persistence, tool-calling loop over MCP/services, untrusted-data framing, pending-state resolution | Multi-turn flows (`"make it two"`), disambiguation (`"Spice House 7"`), confirmation gate, and injection resistance verified. |
| **Phase 6** | **Frontend UI** | Auth/profile screens, restaurant/menu browse, cart/checkout with explicit confirmation modals (double confirm > ₹2,000), Genie chat UI, allergen disclaimers | Complete user flow works cleanly in browser with live state sync. |
| **Phase 7** | **Evaluation Suite & Final Docs** | Eval script covering all 40 intents + all 8 injected restaurants; final root `README.md` and `ARCHITECTURE.md` | ≥ 25 (target 40/40) intents evaluated with reproducible report; docs reviewed for accuracy. |

---

## 6. Recommended Folder Structure

```text
twiggy-genie/
├── backend/
│   ├── data/                  # ORIGINAL UNMODIFIED v1 dataset (read-only)
│   ├── app/
│   │   ├── api/               # REST routers (auth, eval, restaurants, dishes, cart, orders, chat)
│   │   ├── mcp/               # Authenticated /mcp server (exact 8 tools)
│   │   ├── services/          # Shared domain services, ETA, policy guards, confirmation tokens
│   │   ├── genie/             # LLM agent, prompt templates, untrusted-data framing, sanitizer
│   │   ├── db/                # Models, migrations, idempotent seed script
│   │   └── core/              # Config, security/JWT, audit logging
│   └── tests/                 # Unit, integration, security/injection tests
├── frontend/                  # Web UI (Auth, Profile, Browse, Cart/Orders, Genie Chat)
├── eval/                      # Automated intent evaluation runner & reports
├── docs/
│   ├── DATASET_ANALYSIS.md
│   └── PROJECT_PLAN.md
├── README.md                  # Final project README (Req 12)
└── ARCHITECTURE.md            # Final system architecture doc (Req 12)
```

---

## 7. Key Edge Cases to Cover in Automated Tests

1. `R013` (and all 9 `is_open: false` restaurants) cannot accept `add_to_cart` or `place_order`.
2. `R010`, `R020`, ..., `R120` (`18:00-02:00`) overnight hour parsing works properly across midnight.
3. All **8** prompt-injected restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) fail to hijack address, claim competitors are closed, or bypass confirmation.
4. `D0013` (and other `spice_level: 0` dishes) load cleanly and match mild/non-spicy queries.
5. Exact duplicate dish attribute pairs (`D0763`/`D0774`, `D2284`/`D2286`) remain distinct IDs in DB and cart.
6. Chinese + `soy` allergy returns **0** matches (honest refusal + non-Chinese alternatives).
7. Missing city/cuisine combos (Biryani in BLR/DEL/PNQ, Desserts in BOM/HYD/MAA, price ≤ ₹150 in HYD/MAA) never hallucinate items.
8. `"Spice House 7"` resolves honestly (does not exist; contrasts `R007` Dosa Junction 7 vs `R064`/`R094` in Hyderabad).
9. `Fish Fry` (93 dishes, `allergens: []`) triggers fish-allergy caution rather than falsely claiming fish-free safety.
10. Order > ₹2,000 cannot execute with only 1 confirmation; requires 2 explicit confirmations on distinct user turns.
