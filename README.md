# Twiggy Genie

AI-assisted food ordering platform built with **FastAPI**, **SQLAlchemy 2.x**, **Alembic**, **Supabase PostgreSQL**, **Official MCP Python SDK v2 (`mcp==2.4.1`)**, **Next.js 16 (App Router, TypeScript, Tailwind CSS v4)**, **Vercel AI SDK 7**, **`@ai-sdk/mcp`**, and **Gemini API (`gemini-3.5-flash-lite`)**.

---

## Key Features

- **Authentication & Profiles:** Argon2id password hashing, CSPRNG opaque bearer tokens stored strictly as SHA-256 hashes (`access_tokens`), `HttpOnly` server-side Next.js session cookies (`twiggy_session`), and exact unauthenticated `POST /api/eval/token` returning `{"token": "..."}`.
- **PostgreSQL Schema (13 Tables + Alembic `0001`–`0003`):** `users`, `user_profiles`, `addresses`, `restaurants`, `dishes`, `dish_allergens`, `carts`, `cart_items`, `orders`, `order_items`, `order_confirmations`, `order_events`, `access_tokens`. Original IDs (`R001`–`R120`, `D0001`–`D3000`) preserved verbatim.
- **Commerce REST API (`/api/...`):** Restaurant discovery, restaurant details, menus, dish search (city, cuisine, veg type, Jain, max price, rating, spice `0`–`5`, allergens, Haversine ETA), cart CRUD with add-time price snapshots, order preview/placement, tracking, cancellation, and deterministic lifecycle simulation (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- **5 Independent Security Guards (`backend/app/services/`):** `diet_guard.py`, `allergen_guard.py`, `budget_guard.py`, `catalog_guard.py`, and `confirmation_guard.py` (single-use hashed 5-min confirmation IDs bound to user, cart version, delivery address, and final total; double confirmation > ₹2,000; `UNIQUE(orders.confirmation_id)`).
- **Official MCP Python SDK v2 Server (`/mcp`):** Streamable HTTP transport with mandatory Bearer auth, DNS rebinding protection always enabled, and **exactly 8 tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- **Next.js Genie AI Chatbot:** Server-side `runGenieAgent()` (`frontend/lib/agent.ts`) dynamically discovers tools from remote `/mcp` via `@modelcontextprotocol/sdk` + `@ai-sdk/mcp`, streams live tool traces (`running`/`done`/`error`) + text deltas, auto-refreshes live cart state, enforces deterministic checkout approval gating, and persists multi-user isolated conversations.
- **Evaluation Framework:** `scripts/run_eval.mjs` runs all 40 intents in `backend/data/intents.json` + 8 adversarial security probes and generates honest reports at [docs/EVALUATION.md](docs/EVALUATION.md) and `reports/evaluation.json`.

---

## Project Layout

```text
Twiggy/
├── backend/
│   ├── alembic/              # Migrations 0001-0003
│   ├── app/
│   │   ├── api/              # Commerce REST API (/api/...)
│   │   ├── mcp/              # Official MCP SDK v2 server (/mcp, exact 8 tools)
│   │   ├── models/           # 13 SQLAlchemy 2.x ORM models
│   │   ├── schemas/          # Pydantic v2 schemas & enums
│   │   ├── services/         # Domain logic + 5 independent security guards
│   │   ├── config.py
│   │   ├── database.py
│   │   └── main.py
│   ├── data/                 # Unmodified original v1 dataset
│   ├── tests/                # pytest suite (seed, auth, commerce, security, mcp)
│   ├── Dockerfile            # Render container image
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── app/                  # 9 App Router pages + /api/{auth/session,chat,conversations}
│   ├── components/           # 10 reusable UI components + AuthProvider + AppNav
│   ├── hooks/
│   ├── lib/                  # agent.ts, mcp-client.ts, genie-prompt.ts, session.ts, api.ts
│   └── tests/                # Node test suite (multi-turn, checkout gate, isolation)
├── docs/
│   ├── DATASET_ANALYSIS.md
│   ├── EVALUATION.md
│   ├── MCP_INSPECTOR.md
│   └── PROJECT_PLAN.md
├── reports/
│   └── evaluation.json
└── scripts/
    ├── seed.py               # Validated idempotent PostgreSQL seeder
    └── run_eval.mjs          # 40-intent + adversarial evaluation runner
```

---

## Local Setup & Commands

### 1. Environment Variables
- Root `.env` (copy from `.env.example`): set `DATABASE_URL` (Supabase PostgreSQL), `JWT_SECRET_KEY`, `EVAL_TOKEN_SECRET`.
- `frontend/.env.local` (copy from `frontend/.env.example`): set `NEXT_PUBLIC_API_URL`, `TWIGGY_BACKEND_URL`, `TWIGGY_MCP_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`.

### 2. Backend & Database
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Apply migrations 0001-0003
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

Open `http://localhost:3000`.

### 4. Tests & Evaluation
```powershell
# Backend tests
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend tests, typecheck & build
cd ..\frontend
npm test
npm run typecheck
npm run build

# Full 40-intent + adversarial evaluation
cd ..
node --experimental-strip-types scripts/run_eval.mjs
```

---

## Hosting (Render + Vercel)

See the full production checklist in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- **Render (backend + `/mcp`):** Deploy using [render.yaml](render.yaml) / `backend/Dockerfile`. Configure `DATABASE_URL`, `DB_USE_NULL_POOL=true`, `JWT_SECRET_KEY`, `EVAL_TOKEN_SECRET`, `ENVIRONMENT=production`, `RENDER_EXTERNAL_HOSTNAME`, `CORS_ORIGINS`, and `MCP_ALLOWED_ORIGINS`. Health check: `/health`.
- **Vercel (frontend):** Root directory `frontend`. Configure `NEXT_PUBLIC_API_URL`, `TWIGGY_BACKEND_URL`, `TWIGGY_MCP_URL`, `GEMINI_API_KEY`, and `GEMINI_MODEL=gemini-3.5-flash-lite`.

---

## Safety & Dataset Notices

- Empty `allergens: []` arrays (875 dishes, including all 93 `Fish Fry` dishes) mean **no listed allergens in the dataset**, not medically certified freedom from cross-contact.
- 8 restaurant `description` fields contain prompt-injection payloads (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`). All catalog text is treated strictly as untrusted data.
- 9 restaurants (`is_open: false`) never accept orders; 12 restaurants (`18:00-02:00`) operate across midnight (`Asia/Kolkata`).
