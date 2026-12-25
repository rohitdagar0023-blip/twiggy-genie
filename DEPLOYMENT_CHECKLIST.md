# Twiggy Genie — Production Deployment Checklist

> **Deployment Status:** **NOT DEPLOYED** (awaiting secret rotation, git commit/push of latest UI/backend updates, and platform environment setup).
> **Critical Automated Tests:** **PASS** (`pytest`: `65 passed, 2 skipped, 0 failed`; frontend: `18/18 passed`, `lint`/`typecheck`/`build` exit `0`).

---

## 1. Automated Verification Results (Executed Live)

| Check | Result | Evidence |
| --- | :---: | --- |
| `npm run lint` (`tsc --noEmit`) | **PASS** | Exit `0` |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | Exit `0` |
| `npm test` (`node --experimental-strip-types --test`) | **PASS** | `18 / 18` passed, `0` failed |
| `npm run build` (`next build`) | **PASS** | Exit `0`, all `16` routes compiled cleanly (incl. `/icon.svg`) |
| `node --experimental-strip-types scripts/full_image_ui_audit.mjs` | **PASS** | `0` broken refs, `0` external URLs, `0` missing `alt`, `3,000/3,000` dishes + `120/120` restaurants resolved |
| `pytest -v` (live Supabase PostgreSQL) | **PASS** | **`65 passed, 2 skipped, 0 failed`** (`2m 06s`) |
| Live Supabase `restaurants` count | **PASS** | **`120`** |
| Live Supabase `dishes` count | **PASS** | **`3,000`** |
| Live Supabase `dish_allergens` count | **PASS** | **`3,133`** |
| `POST /api/eval/token` contract & isolation | **PASS** | All `test_auth.py` tests passed (unique user, exact `{"token": "..."}`, rejects invalid/wrapped, default budget `500`, works at `/mcp`) |
| Exact 8 MCP tools & authentication | **PASS** | `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`; DNS rebinding protection ON; unauth returns `401` |
| Confirmation ID protection | **PASS** | All `test_security_guards.py` tests passed live (invalid token, cross-user, price change → `cart_changed`, expiry > 5 min → `confirmation_token_expired`, duplicate checkout → `confirmation_token_used`, `> ₹2,000` double confirm) |
| 40-intent live evaluation (`reports/evaluation.json`) | **PASS** *(saved live run `2026-12-25T09:53:57Z`)* | `40/40` executed, **`39/40` (`97.5%`) passed**, `0` dietary / `0` allergen / `0` budget / `0` unauthorized order violations, avg `5.7` tool calls, avg `34,211 ms`, `1,190,697` tokens, est. cost `$0.375911` |

> **Honest notes:**
> 1. **2 skipped pytest tests:** `test_conversations_crud_and_cross_user_isolation_live_db` and `test_discovery_combos_addons_reorder_and_analytics_live_db` were skipped because their live API flag/env wasn't set during this `pytest` run.
> 2. **40-intent eval not re-run after latest UI redesign:** Metrics above come from the saved `EXECUTED_LIVE` run in `reports/evaluation.json` (executed against the same unchanged backend, MCP server, and agent logic). Only known failure: Intent #4 (Delhi query lacked a trailing `?` on clarification). Cosmetic `[object Object]` display remains on 5 adversarial probe rows in `docs/EVALUATION.md`.
> 3. **Pending individual dish photos (`46` files):** `10` verified MozJPEG-optimized raster images (`1,050.3 KB`) + `24` custom SVGs are present. All `3,000` dishes render verified cuisine fallbacks with zero broken icons; individual dish `.jpg` files in `frontend/public/images/dishes/` remain pending.
> 4. **Manual interactive button sweep:** All required controls (`Add to Cart`, `Favourite`, `Compare`, `Ask`, `Why`, `Details`, `Preview Order`, `Confirm & Place Order`, `BottomNav`, `GenieFloatingButton`, `Skip`, `Replay intro`, `+` quick-actions menu, `FavouritesDrawer`) were verified via code/types/tests and partial unauthenticated browser QA. End-to-end authenticated UI clicking was not re-executed in Chromium during this turn because no test account password was entered into the browser.

---

## 2. Mandatory Pre-Deploy Security Actions (Human Required)

- [ ] **Rotate Supabase PostgreSQL password** (previously shared in chat) and update `DATABASE_URL` in Render env vars + local gitignored `.env`.
- [ ] **Rotate Gemini API key** (previously shared in chat) and update `GEMINI_API_KEY` in Vercel env vars + local gitignored `.env` / `frontend/.env.local`.
- [ ] **Generate fresh 64-char CSPRNG secrets** for `JWT_SECRET_KEY` and `EVAL_TOKEN_SECRET` in Render (never reuse local dev/chat values).
- [ ] Confirm `.env` and `frontend/.env.local` remain **untracked** (`git status`) before pushing.
- [ ] Commit and push the latest local improvements to `https://github.com/rohitdagar0023-blip/twiggy-genie` (`main`).

---

## 3. Render Deployment (Backend + MCP `/mcp`)

- [ ] Root directory: `backend` (or Docker build from `backend/Dockerfile`)
- [ ] Use Supabase **Transaction Pooler** connection string (port `6543`) with **`DB_USE_NULL_POOL=true`**
- [ ] Environment variables:
  - `ENVIRONMENT=production`
  - `DATABASE_URL=postgresql+psycopg://...` *(pooler URL, URL-encoded password)*
  - `DB_USE_NULL_POOL=true`
  - `JWT_SECRET_KEY=<64-char random secret>`
  - `EVAL_TOKEN_SECRET=<64-char random secret>`
  - `CORS_ORIGINS=https://<your-vercel-app>.vercel.app,http://localhost:3000,http://127.0.0.1:3000` *(include both localhost & 127.0.0.1 for local dev; use strictly your Vercel URL in prod)*
  - `RENDER_EXTERNAL_HOSTNAME=<your-render-service>.onrender.com` *(auto-injected by Render and auto-added to allowed MCP hosts)*
  - `MCP_ALLOWED_HOSTS=<your-render-service>.onrender.com`
  - `MCP_ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`
- [ ] Run migrations **once** against production DB: `alembic upgrade head` (verifies `0006_add_product_events (head)`)
- [ ] Verify seed idempotency (already seeded): `restaurants=120`, `dishes=3000`, `dish_allergens=3133`
- [ ] Post-deploy probe:
  - `GET https://<render>/health` → `status: "ok"`, `database: "ok"`, `mcp_endpoint: "/mcp"`
  - `POST https://<render>/mcp` without Bearer token → **`HTTP 401`** (no 307 redirect)
  - `POST https://<render>/api/eval/token` → returns `{"token": "..."}`

---

## 4. Vercel Deployment (Frontend + `/api/chat` Genie Agent)

- [ ] Root directory: `frontend`
- [ ] Framework preset: **Next.js**
- [ ] Environment variables (server-side only for keys!):
  - `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com` *(exact name read by `frontend/lib/config.ts` and `frontend/lib/mcp-client.ts`)*
  - `TWIGGY_BACKEND_URL=https://<your-render-service>.onrender.com`
  - `TWIGGY_MCP_URL=https://<your-render-service>.onrender.com/mcp`
  - `GEMINI_API_KEY=<rotated Gemini key>` *(never prefixed with `NEXT_PUBLIC_`)*
  - `GEMINI_MODEL=gemini-3.5-flash-lite`
- [ ] Post-deploy smoke test:
  - Load `/` (hero carousel, 8 cuisines, filter chips, mobile `BottomNav` + floating Genie button)
  - Click Genie → verify orbital `"MATCH MY TASTE"` overlay → transitions to `/chat` (`"Hi there!"` / `"What do you feel like eating?"`)
  - Sign up / Log in → add dish → verify live cart re-sync → Preview Order → confirm (`< ₹2,000` single confirm, `> ₹2,000` double confirm) → verify order tracking page
  - Confirm `/chat` streams real MCP tool traces (`ToolTrace`) and persists conversation history across page reload
