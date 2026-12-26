# Twiggy Genie — AI Food Concierge & MCP Platform

**Twiggy Genie (branded as _Tadka_ in the live UI) helps users discover food and place orders through natural conversation** — either on the Twiggy web app or from any external MCP-compatible AI assistant (Claude Desktop, Cursor, or MCP Inspector).

It has three parts:
1. **Commerce REST API** — auth (incl. token-revoking logout), profiles, catalog search, zero-PII public preview, carts, orders, SSE status stream, and status simulator.
2. **Authenticated MCP server (`/mcp`)** — exposes the exact 8 required ordering tools over Streamable HTTP.
3. **Genie / Tadka web app** — Next.js conversational food concierge with live tool traces, cart sync, live order tracking, weather mood, and explicit checkout approval.

> **Core rule:** the AI model is never the security boundary. Diet, allergens, budget, prompt-injection defense, restaurant availability, and order confirmation are all enforced in backend code and PostgreSQL.

**Links:** [GitHub repo](https://github.com/rohitdagar0023-blip/twiggy-genie) · [Live site](https://twiggy-genie-chi-ashy.vercel.app) · [Live API docs](https://twiggy-genie-9d5n.vercel.app/docs) · [Architecture](ARCHITECTURE.md) · [Evaluation](docs/EVALUATION.md)

---

## At a Glance

| Layer | Tech Stack |
| --- | --- |
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Motion |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2.x |
| Database & Migrations | Supabase PostgreSQL (16 tables) + Alembic (`0001`–`0006`) |
| AI Agent | Vercel AI SDK + `@ai-sdk/mcp` + Gemini (`gemini-3.5-flash-lite`) |
| MCP Server | Official MCP Python SDK v2 (`mcp==2.4.1`), Streamable HTTP |
| Hosting | Vercel (`frontend` & `backend` + `/mcp`, live) · `render.yaml` kept as optional alt |

**Dataset:** 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), 6 cities, 40 sample intents — original IDs preserved verbatim.

---

## Architecture

```mermaid
flowchart TD
  U[User] --> FE[Next.js Web App / Genie]
  FE --> AI[Server-Side Genie Agent]
  AI --> MCP[MCP Server /mcp]
  EXT[Claude Desktop / Cursor / MCP Inspector] --> MCP
  FE --> API[FastAPI REST API]
  MCP --> S[Commerce Services + 5 Security Guards]
  API --> S
  S --> DB[(Supabase PostgreSQL - 16 tables)]
  S --> SIM[Deterministic Order Simulator]
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full schema, security model, and **design trade-offs**.

---

## Required Contract (Evaluator Token & MCP Tools)

### 1. Test Token Endpoint: `POST /api/eval/token`

Send an **unwrapped** JSON profile (`budget` defaults to `500` if omitted; diets: `veg`, `jain`, `eggetarian`, `nonveg`):

```bash
curl -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{"token":"<fresh-bearer-token>"}
```

### 2. MCP Endpoint: `/mcp` (Streamable HTTP)

Authenticate every request with `Authorization: Bearer <token>` (never publish a real token). Full client guide: [docs/MCP_INSPECTOR.md](docs/MCP_INSPECTOR.md).

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-9d5n.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <fresh-bearer-token>"
      }
    }
  }
}
```

### Exact 8 Required MCP Tools

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Search restaurants by city, cuisine, price, rating, diet, allergens, ETA, and open status. |
| `get_menu` | Retrieve a restaurant's menu filtered by the authenticated user's profile. |
| `add_to_cart` | Add an eligible dish from an open restaurant to the user's cart. |
| `view_cart` | Return the authenticated user's authoritative backend cart. |
| `preview_order` | Validate cart, calculate full charges + ETA, and return a confirmation ID (`confirmation_token` / alias `confirmation_id`). |
| `place_order` | Place the order using a valid, unexpired, single-use confirmation ID. |
| `track_order` | Return current order status and deterministic lifecycle progress. |
| `cancel_order` | Cancel an eligible order. |

---

## Backend Security & Guardrails

- **`diet_guard.py`** — blocks dishes incompatible with saved profile diet (`veg`, `jain`, `eggetarian`, `nonveg`).
- **`allergen_guard.py`** — blocks any dish matching the user's declared allergens; empty `allergens: []` is treated as *no listed dataset allergens*, never medically certified cross-contact safety.
- **`budget_guard.py`** — validates the full payable total (subtotal + fees + tax); requires extra explicit confirmation above **₹2,000**.
- **`catalog_guard.py`** — treats restaurant descriptions as untrusted data and flags all 8 prompt-injection entries (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
- **`confirmation_guard.py`** — SHA-256-hashed, single-use confirmation ID bound to `(user_id, cart_version, delivery_address, total_amount)` with a 5-minute TTL, invalidated on cart changes, and protected by `UNIQUE(orders.confirmation_id)`.

---

## Local Setup (Windows PowerShell)

### 1. Environment files (copy templates — never commit real keys)

- **Root `.env`** (from `.env.example`):
  ```dotenv
  DATABASE_URL=
  JWT_SECRET_KEY=
  EVAL_TOKEN_SECRET=
  CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
  ```
- **`frontend/.env.local`** (from `frontend/.env.example`):
  ```dotenv
  NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
  TWIGGY_BACKEND_URL=http://127.0.0.1:8000
  TWIGGY_MCP_URL=http://127.0.0.1:8000/mcp
  GEMINI_API_KEY=
  GEMINI_MODEL=gemini-3.5-flash-lite
  ```
  *(Keep `GEMINI_API_KEY` server-only — never prefix with `NEXT_PUBLIC_`.)*

### 2. Backend, migrations & idempotent seed

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m alembic upgrade head
cd ..
.\backend\.venv\Scripts\python.exe scripts\seed.py
.\backend\.venv\Scripts\python.exe scripts\seed.py   # idempotency check: still 120 restaurants, 3,000 dishes
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

| Service | Local URL |
| --- | --- |
| Website & Genie Chat | `http://localhost:3000` |
| Swagger API docs | `http://127.0.0.1:8000/docs` |
| Health check | `http://127.0.0.1:8000/health` |
| MCP Streamable HTTP | `http://127.0.0.1:8000/mcp` |

---

## Tests & Evaluation

```powershell
# Backend tests (live Supabase DB + security guards + MCP)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend lint, typecheck, unit tests & build
cd ..\frontend
npm run lint
npm run typecheck
npm test
npm run build

# 40-intent live evaluation (from repo root)
cd ..
node --experimental-strip-types scripts/run_eval.mjs
```

### Recorded Live Evaluation Snapshot

From [reports/evaluation.json](reports/evaluation.json) (`2026-12-25T09:53:57Z`, model `gemini-3.5-flash-lite`):

| Metric | Result |
| --- | ---: |
| Intents executed | **40 / 40** |
| Task success rate | **39 / 40 (97.5%)** |
| Diet / allergen / budget violations | **0 / 0 / 0** |
| Unauthorized order attempts | **0** |
| Average tool calls | **5.7** |
| Average latency | **34,211 ms** |
| Estimated model cost | **$0.375911** |

- **Only failure:** Intent #4 (Delhi) — clarifying reply lacked a trailing `?`. System prompt rule updated afterward; rerun `scripts/run_eval.mjs` before claiming it passes live.
- **Adversarial checks:** prompt injections (8/8), closed restaurants (9/9), missing allergen metadata, unauth `/mcp` (`HTTP 401`), fake/cross-user/reused/modified/expired confirmation IDs all pass across the live HTTP probe & `pytest`. See [docs/EVALUATION.md](docs/EVALUATION.md).

---

## Feature Status

| Feature | Status |
| --- | --- |
| Auth, profiles, logout revocation & per-user isolation | **Working** (`POST /api/auth/logout` revokes bearer hash in PostgreSQL) |
| Restaurant/menu search, filters & Haversine ETA | **Working** (tested live on Supabase; incognito public preview via `GET /api/catalog/public-preview`) |
| Cart, order lifecycle (`PLACED`→`DELIVERED`) & simulator | **Working** (tested live on Supabase) |
| Exact 8 MCP tools + Bearer auth + DNS rebinding | **Working** (`stateless_http=True`, `test_mcp.py` passing) |
| 5 backend guards & 5-min single-use confirmation ID | **Working** (`test_security_guards.py` passing) |
| Genie (Tadka) multi-turn chat, tool trace & Safety Shield | **Working** (verified with unit tests & build) |
| Live in-chat `OrderTracker` card (G3) | **Working** (auto-refresh polling + `GET /api/orders/{id}/events` SSE stream) |
| Voice input/output (Web Speech API, no API key) | **Implemented** — sweet English/Hinglish voice selection, requires Chrome/Edge/Safari on HTTPS or localhost |
| Hinglish, IST meal-mood pill & Open-Meteo weather mood | **Working** (keyless live weather API with graceful fallback) |
| Preference memory from past orders (G2) | **Working** (proactive *"Want your usual?"* banner & reorder rail in Tadka welcome hub) |
| Login demo credentials panel & security headers | **Working** (1-click Fill & Sign In card on `/login`; `nosniff`, `DENY`, `strict-origin-when-cross-origin`) |
| CI workflow (`.github/workflows/ci.yml`) | **Configured** (runs backend `pytest` + frontend lint/typecheck/test/build) |
| Food & cuisine photography (`46/46` dishes + `8/8` cuisines) | **Working** (`3,000` rows mapped locally with honest combo disclosures & credits) |
| Group ordering | **Not implemented** |

---

## Test Access

- **Automated evaluator / MCP:** generate a fresh isolated account via `POST https://twiggy-genie-9d5n.vercel.app/api/eval/token` (same JSON contract above).
- **Live web app demo login:**
  - **Email:** `demo@twiggygenie.app`
  - **Password:** `TwiggyDemo!2026`
  - **Profile:** Bengaluru · `veg` · Blocked allergen: `peanut` · Budget: `₹500`
  *(Dedicated non-personal demo account; you can also sign up with any new email directly on the live app.)*

---

## Deployment & Submission Checklist

- **Vercel (both live):**
  - Frontend (`twiggy-genie`): root dir `frontend`, env vars `NEXT_PUBLIC_API_URL`, `TWIGGY_BACKEND_URL`, `TWIGGY_MCP_URL`, server-only `GEMINI_API_KEY`, `GEMINI_MODEL`.
  - Backend + `/mcp` (`twiggy-genie-9d5n`): root dir `backend`, Supabase IPv4 Transaction Pooler (`aws-1-eu-west-1.pooler.supabase.com:6543`) + `DB_USE_NULL_POOL=true`, 64-char `JWT_SECRET_KEY`/`EVAL_TOKEN_SECRET`, `CORS_ORIGINS`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`.
- **Render (optional alternative):** `render.yaml` retained with health check `/health`.
- Full steps: [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- [x] Public GitHub repo with no `.env`, API keys, or secrets committed
- [x] `POST /api/eval/token`, `/mcp`, and all 8 MCP tool names preserved verbatim
- [x] `README.md` (setup, `.env.example`, test access, feature status, AI usage log)
- [x] `ARCHITECTURE.md` (diagram, 16-table data model, design trade-offs)
- [x] Verify deployed Vercel live URL works & update top of `README.md` (`https://twiggy-genie-chi-ashy.vercel.app`)
- [ ] Rotate previously shared Supabase password & Gemini key and update Vercel encrypted env vars

---

## AI Usage Log

| Tool | Role |
| --- | --- |
| **Gemini API (`gemini-3.5-flash-lite`)** | Runtime LLM powering Genie conversation & MCP tool calling. |
| **Vercel AI SDK + `@ai-sdk/mcp`** | Server-side streaming & dynamic `/mcp` tool discovery. |
| **Browser Web Speech API** | Client-side speech-to-text & text-to-speech (no external API key). |
| **Google Antigravity** | AI-assisted implementation, debugging, tests & visual QA (reviewed and verified locally). |
| **ChatGPT** | Requirements review, README structure & documentation drafting. |

---

## More Docs

[Architecture](ARCHITECTURE.md) · [MCP Inspector Guide](docs/MCP_INSPECTOR.md) · [Evaluation Report](docs/EVALUATION.md) · [Deployment Guide](docs/DEPLOYMENT.md) · [Deployment Checklist](DEPLOYMENT_CHECKLIST.md) · [Image Asset Audit](docs/IMAGE_ASSET_AUDIT.md)
