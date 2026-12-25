# Production Deployment Guide — Supabase PostgreSQL, Render & Vercel

> **Security Rule:** Never commit `.env` files, database passwords, signing secrets, or `GEMINI_API_KEY` into source code or Git history.

---

## 1. Supabase PostgreSQL Setup

1. Create or open your Supabase project (e.g. `eu-west-1`).
2. Navigate to **Connect** in the Supabase dashboard and copy your connection string:
   - **Recommended for Alembic migrations & local seeding (Session pooler, port `5432`):**
     ```text
     postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres
     ```
   - **Recommended for serverless / high-concurrency Render backend (Transaction pooler, port `6543`):**
     ```text
     postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres
     ```
     Set `DB_USE_NULL_POOL=true` when using port `6543`. The backend automatically sets `prepare_threshold=None` and `sslmode=require` for Supabase hosts (`*.supabase.co`, `*.pooler.supabase.com`).

3. Configure `Twiggy/.env` locally (never commit it):
   ```env
   ENVIRONMENT=production
   DATABASE_URL=<paste-supabase-connection-string>
   DB_USE_NULL_POOL=true
   JWT_SECRET_KEY=<generate-strong-random-32+-byte-secret>
   EVAL_TOKEN_SECRET=<generate-strong-random-32+-byte-secret>
   CORS_ORIGINS=https://<your-vercel-app>.vercel.app
   MCP_ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app
   ```

---

## 2. Production Database Migrations (Alembic)

All 13 tables, constraints, indexes, and Supabase Row Level Security (RLS) policies are managed exclusively through **Alembic**:

| Revision | Description |
| --- | --- |
| `0001_initial_schema` | Creates all 13 tables (`users`, `user_profiles`, `addresses`, `restaurants`, `dishes`, `dish_allergens`, `carts`, `cart_items`, `order_confirmations`, `orders`, `order_items`, `order_events`, `access_tokens`), foreign keys, CHECK constraints, and search indexes (including GIN on `user_profiles.allergens`). |
| `0002_order_lifecycle_statuses` | Enforces uppercase lifecycle states (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`). |
| `0003_security_confirm_unique` | Adds `carts.version` (`CHECK >= 1`) and `UNIQUE(orders.confirmation_id)`. |
| `0004_enable_rls_public_tables` | Enables PostgreSQL RLS on all 13 public tables (deny-all for Supabase Data API `anon`/`authenticated`; FastAPI connects as the DB owner). |

### Run Migrations
```powershell
cd backend
.\.venv\Scripts\alembic.exe current
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\alembic.exe current
```

### Generate SQL Preview Without Applying (Optional Audit)
```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head --sql
```

### Roll Back One Revision (If Needed)
```powershell
cd backend
.\.venv\Scripts\alembic.exe downgrade -1
```

*(Note: Alembic reads `DATABASE_URL` directly from environment variables and fails immediately if unset — no credentials exist in `alembic.ini` or `alembic/env.py`.)*

---

## 3. Safe Idempotent Production Seed

The production seeder (`scripts/seed.py`) validates every record before opening any write transaction, uses `INSERT ... ON CONFLICT DO NOTHING`, and **never deletes, truncates, or touches existing `users`, `carts`, or `orders`**.

```powershell
# 1. Validate unmodified dataset offline (no DB required)
.\backend\.venv\Scripts\python.exe scripts\seed.py --dry-run

# 2. Seed production database (safe to run multiple times)
.\backend\.venv\Scripts\python.exe scripts\seed.py

# 3. Verify idempotency (second run inserts 0 rows; existing users & orders untouched)
.\backend\.venv\Scripts\python.exe scripts\seed.py

# 4. Read-only count verification
.\backend\.venv\Scripts\python.exe scripts\seed.py --verify-only
```

Expected catalog counts:
- `restaurants`: **120** (`R001`–`R120`)
- `dishes`: **3,000** (`D0001`–`D3000`)
- `dish_allergens`: **3,133**
- `empty allergens[]`: **875** (*undeclared in dataset, NOT certified freedom from cross-contact*)

---

## 4. Deploy Backend + `/mcp` to Render

1. Push the repository to GitHub (confirm `.env` and `frontend/.env.local` are ignored via `git status`).
2. In Render, choose **New → Blueprint** and select this repo (uses [render.yaml](../render.yaml)), or create a Docker Web Service rooted at `backend/`.
3. Set required Render environment variables:
   - `ENVIRONMENT=production`
   - `DATABASE_URL` *(Supabase pooler URL)*
   - `DB_USE_NULL_POOL=true`
   - `JWT_SECRET_KEY` *(strong random value)*
   - `EVAL_TOKEN_SECRET` *(strong random value)*
   - `CORS_ORIGINS=https://<your-vercel-domain>.vercel.app`
   - `MCP_ALLOWED_ORIGINS=https://<your-vercel-domain>.vercel.app`
   - Render automatically sets `RENDER_EXTERNAL_HOSTNAME`, which the backend adds to MCP's DNS rebinding `allowed_hosts` allowlist (DNS rebinding protection stays **ON**).
4. Run `alembic upgrade head` and `python scripts/seed.py` against the Supabase `DATABASE_URL` once before routing traffic.
5. Verify live health:
   - `GET https://<render-host>/health` → `{"status":"ok","environment":"production","database":"ok","mcp_endpoint":"/mcp"}`
   - `POST https://<render-host>/mcp` (without token) → `HTTP 401` (`WWW-Authenticate: Bearer`)

---

## 5. Deploy Frontend to Vercel

1. In Vercel, import the repo and set **Root Directory** to `frontend`.
2. Set environment variables:
   - `NEXT_PUBLIC_API_URL=https://<render-host>`
   - `TWIGGY_BACKEND_URL=https://<render-host>`
   - `TWIGGY_MCP_URL=https://<render-host>/mcp`
   - `GEMINI_API_KEY=<server-side-key>` *(never prefix with `NEXT_PUBLIC_`)*
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
3. Deploy and verify login, restaurant discovery, Genie streaming chat, live cart, order preview/confirm, and order tracking.

> **Serverless note:** `frontend/lib/conversation-store.ts` stores per-user conversation JSON files locally under `.data/conversations/`. Before running across multiple serverless Vercel instances, back it with Supabase PostgreSQL or Redis.

---

## 6. Troubleshooting

| Symptom | Cause & Fix |
| --- | --- |
| `/health` returns `database: "not_configured"` | `DATABASE_URL` is unset in environment / `.env`. |
| `/health` returns `database: "unavailable"` | Wrong host/password, firewall/IPv6 issue, or paused Supabase project. Verify via Supabase **Connect → Session/Transaction Pooler**. |
| `prepared statement already exists` on port `6543` | Ensure `DB_USE_NULL_POOL=true` and psycopg3 `prepare_threshold=None` (already enabled in `database.py` and `alembic/env.py`). |
| `421 Misdirected Request` on `/mcp` | Render hostname not in `MCP_ALLOWED_HOSTS` — verify `RENDER_EXTERNAL_HOSTNAME` or add hostname to `MCP_ALLOWED_HOSTS`. |
| `401` on `/api/chat` | Missing/expired `twiggy_session` `HttpOnly` cookie — sign in again. |
