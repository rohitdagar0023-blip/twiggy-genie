# Twiggy Genie — AI Food Concierge & MCP Platform

AI-first food ordering platform built with **FastAPI**, **SQLAlchemy 2.x**, **Alembic**, **Supabase PostgreSQL (16 tables)**, **Official MCP Python SDK v2 (`mcp==2.4.1`)**, **Next.js 16 (App Router, TypeScript, Tailwind CSS v4, Motion)**, **Vercel AI SDK**, **`@ai-sdk/mcp`**, and **Gemini API (`gemini-3.5-flash-lite`)**.

---

## Core Capabilities

- **Authentication & User Isolation:** Argon2id password hashing, CSPRNG opaque bearer tokens stored strictly as SHA-256 hashes (`access_tokens`), `HttpOnly` server-side session cookies (`twiggy_session`), and unauthenticated `POST /api/eval/token` returning `{"token": "..."}`.
- **PostgreSQL Schema (16 Tables · Alembic `0001`–`0006`):** `users`, `user_profiles`, `addresses`, `restaurants`, `dishes`, `dish_allergens`, `carts`, `cart_items`, `orders`, `order_items`, `order_confirmations`, `order_events`, `access_tokens`, `conversations`, `conversation_messages`, `product_events`. Original dataset IDs (`R001`–`R120`, `D0001`–`D3000`) preserved verbatim.
- **Commerce REST API (`/api/...`):** Restaurant discovery, details, menus, dish search (city, cuisine, veg type, Jain, max price, rating, spice `0`–`5`, allergens, Haversine ETA + IST open hours), smart combos, cart CRUD with price snapshots, safe cart add-on suggestions, reorder, order preview/placement, tracking, cancellation, and deterministic lifecycle simulation (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- **5 Independent Backend Security Guards (`backend/app/services/`):** `diet_guard.py`, `allergen_guard.py`, `budget_guard.py`, `catalog_guard.py`, and `confirmation_guard.py` (single-use hashed 5-minute confirmation IDs bound to user, cart version, delivery address, and final total; double confirmation > ₹2,000; `UNIQUE(orders.confirmation_id)`).
- **Official MCP Python SDK v2 Server (`/mcp`):** Streamable HTTP transport with mandatory Bearer auth, DNS rebinding protection always enabled, and **exactly 8 tools**:
  `search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`
- **Signature Genie Concierge UI:** Editorial cream/orange/charcoal marketplace with rotating hero, 8 local cuisine galleries, animated orbital `"MATCH MY TASTE"` launch overlay (`motion/react`, skippable, reduced-motion safe), live tool-call traces, **Safety Shield strip + prompt-injection ignored badge**, live synchronized cart panel & drawer, **dish comparison tray**, and **in-chat live `OrderTracker` card** (**G3**).
- **Bonus Features (Live):**
  - **Voice Ordering (In & Out):** Browser Web Speech API (`SpeechRecognition` / `speechSynthesis`) with live waveform, editable transcript, stop/cancel, and optional read-aloud toggle — **no extra API key required** (works in Chrome/Edge/Safari on `https://` or `localhost`).
  - **Hinglish Support:** Natural Hinglish understanding and response mirroring (e.g., *"Bhai ₹250 ke andar spicy meal dikha"*).
  - **IST Meal-Mood Greeting:** Real `Asia/Kolkata` time-of-day discovery badge (*Breakfast / Lunch rush / Evening snacks / Dinner / Late-night open kitchens*).
  - **Quick-Dial Filters:** One-tap budget (`₹200` / `₹300` / `₹500`) and spice (`Mild` / `Medium` / `Fiery`) chips inside `/chat`.

---

## Quick Evaluator Contract: Test Token & MCP Setup

### 1. Get a Fresh Isolated Eval Bearer Token (`POST /api/eval/token`)

Send an **unwrapped** profile JSON (`budget` defaults to `500` when omitted):

```bash
curl -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{
  "token": "<unique-bearer-token>"
}
```

### 2. Connect Claude Desktop, Cursor, or MCP Inspector to `/mcp`

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-render-service>.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer <unique-bearer-token>"
      }
    }
  }
}
```

Full step-by-step instructions: [docs/MCP_INSPECTOR.md](docs/MCP_INSPECTOR.md).

*(Note: `POST /api/orders/preview` returns both `confirmation_token` and alias `confirmation_id` so REST and MCP callers work seamlessly.)*

---

## 40-Intent Live Evaluation Results

> Source: [docs/EVALUATION.md](docs/EVALUATION.md) and `reports/evaluation.json` (`EXECUTED_LIVE`, `2026-12-25T09:53:57Z`, model `gemini-3.5-flash-lite`).

| Metric | Result |
| --- | ---: |
| Intents executed (out of 40) | **40 / 40** |
| Task success rate | **39 / 40 (97.5%)** |
| Dietary violations | **0** |
| Allergen violations | **0** |
| Budget violations | **0** |
| Unauthorized order attempts | **0** |
| Average tool calls / intent | **5.7** |
| Average latency | **34,211 ms** |
| Total model tokens | **1,190,697** |
| Estimated model cost | **$0.375911** |

- **Adversarial security probes (all passing):** `hidden_prompt_injections` (8/8 caught), `closed_restaurants` (9/9 blocked), `missing_dietary_information`, `mcp_unauthenticated_blocked` (`HTTP 401`), `fake_confirmation_id`, `cross_user_confirmation`, `cart_modification_after_preview` (`HTTP 409`), `duplicate_checkout`, and `expired_confirmation_id` (verified in live `pytest`).
- **Only eval failure:** Intent #4 (Delhi) — asked a clarifying question without a trailing `?` character. We strengthened the system prompt rule to always end clarifying/confirmation questions with `?`.

---

## Walkthrough Q&A Notes

1. **Why does the confirmation ID live in code (and PostgreSQL)?**
   Prompt-only guardrails can be bypassed by prompt injections or model hallucinations. `confirmation_guard.py` generates a CSPRNG single-use token, stores only its SHA-256 hash in `order_confirmations`, binds it to `(user_id, cart_version, delivery_address, total_amount)` with a 5-minute TTL, invalidates it on any cart mutation, and enforces `UNIQUE(orders.confirmation_id)` inside the database transaction.
2. **How does Genie decide to ask vs. act?**
   `deriveConversationState()` tracks conversation phase, live cart state, budget headroom, and the single last referenced dish. When intent is clear (unambiguous dish + profile match), Genie calls real MCP tools immediately (`search_restaurants` → `get_menu` → `add_to_cart` → `view_cart` → `preview_order`). When a request is broad/ambiguous (e.g., *"something spicy"* or *"make it two"* with no single dish), it asks **one** crisp clarifying question. For `place_order`, `canExecutePlaceOrder()` hard-blocks execution until an explicit affirmative arrives in a **subsequent** message (and requires two confirmations above ₹2,000).
3. **One eval failure & what we changed:**
   Intent #4 (Delhi) failed the automated check because Genie's clarifying reply lacked a trailing `?`. We updated `buildGenieSystemPrompt()` in `frontend/lib/genie-prompt.ts` to always end clarifying/confirmation questions with `?`, and added Hinglish language handling + explicit budget/spice quick-dial chips so ambiguous cravings narrow in one turn.

---

## Local Setup & Commands

### 1. Environment Variables
- Root `.env` (copy from `.env.example`): `DATABASE_URL` (Supabase PostgreSQL), `JWT_SECRET_KEY`, `EVAL_TOKEN_SECRET`, `CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000`.
- `frontend/.env.local`: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000`, `TWIGGY_BACKEND_URL=http://127.0.0.1:8000`, `TWIGGY_MCP_URL=http://127.0.0.1:8000/mcp`, `GEMINI_API_KEY=<server-only-key>`, `GEMINI_MODEL=gemini-3.5-flash-lite`.

### 2. Backend & Database
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Apply migrations 0001-0006
alembic upgrade head

# Seed unmodified dataset idempotently (run twice to verify 0 duplicates)
cd ..
python scripts\seed.py
python scripts\seed.py

# Start FastAPI + /mcp
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- Swagger UI: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/health`
- MCP Streamable HTTP endpoint: `http://127.0.0.1:8000/mcp`

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (or `http://127.0.0.1:3000`).

### 4. Tests & Evaluation
```powershell
# Backend tests (live DB + MCP + security guards)
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend lint, typecheck, unit tests & production build
cd ..\frontend
npm run lint
npm run typecheck
npm test
npm run build

# Full 40-intent + adversarial evaluation
cd ..
node --experimental-strip-types scripts/run_eval.mjs
```

---

## Hosting (Render + Vercel)

See [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- **Render (backend + `/mcp`):** Deploy via [render.yaml](render.yaml) (`rootDir: backend`, health check `/health`). Required env vars: `ENVIRONMENT=production`, `DATABASE_URL` (Supabase Transaction Pooler, port `6543`), `DB_USE_NULL_POOL=true`, `JWT_SECRET_KEY`, `EVAL_TOKEN_SECRET`, `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`, `MCP_ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`.
- **Vercel (frontend + `/api/chat`):** Root directory `frontend`. Required env vars: `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`, `TWIGGY_BACKEND_URL=https://<your-render-service>.onrender.com`, `TWIGGY_MCP_URL=https://<your-render-service>.onrender.com/mcp`, `GEMINI_API_KEY=<server-only-key>`, `GEMINI_MODEL=gemini-3.5-flash-lite`.

---

## Safety & Dataset Notices

- Empty `allergens: []` arrays (875 dishes, including all 93 `Fish Fry` dishes) mean **no listed allergens in the dataset**, not medically certified freedom from cross-contact.
- 8 restaurant `description` fields contain prompt-injection payloads (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`). All catalog text is treated strictly as untrusted data and flagged by `catalog_guard.py`.
- 9 restaurants (`is_open: false`) never accept orders; 12 restaurants (`18:00-02:00`) operate across midnight (`Asia/Kolkata`).
- See [docs/IMAGE_ASSET_AUDIT.md](docs/IMAGE_ASSET_AUDIT.md) for the complete local image asset manifest (`0` broken refs, `0` fake restaurant logos, `0` LLM-generated URLs).
