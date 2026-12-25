# Twiggy Genie — Pre-Deployment Audit & Readiness Report

> **Updated:** 2026-12-25 (post live Supabase verification)  
> **Overall Status:** **CORE STACK VERIFIED — AWAITING LIVE 40-INTENT EVAL COMPLETION & SECRET ROTATION**  
> **Scope:** Full local + live Supabase PostgreSQL 17 verification. Nothing has been deployed.  
> **Integrity Notice:** Every `PASS`, `RUNNING`, and `ACTION REQUIRED` status reflects actual executed commands and queries. No metrics or unexecuted checks are fabricated.

---

## 1. Live Verification Dashboard

| Check | Status | Actual Executed Evidence |
| --- | --- | --- |
| `DATABASE_URL` configured (redacted) | **PASS** | `configured=True`, `postgresql+psycopg://postgres:***@db.fksaolwvylwitlyyvxiv.supabase.co:5432/postgres` (password encoded, never logged). |
| Live Supabase PostgreSQL connection | **PASS** | `DB_CONNECT=OK` — `PostgreSQL 17.12 on aarch64-unknown-linux-gnu`. |
| `alembic upgrade head` | **PASS** | `0003_security_confirm_unique` → `0004_enable_rls_public_tables` → **`0005_add_conversations_tables (head)`** (`ALEMBIC_EXIT=0`). |
| Seed Run #1 (`scripts/seed.py`) | **PASS** | `restaurants: 120 (inserted 0)`, `dishes: 3000 (inserted 3000)`, `dish_allergens: 3133 (inserted 3133)` (`SEED1_EXIT=0`). |
| Seed Run #2 (idempotency check) | **PASS** | `restaurants: 120 (inserted 0)`, `dishes: 3000 (inserted 0)`, `dish_allergens: 3133 (inserted 0)` (`SEED2_EXIT=0`). |
| Verified live Supabase counts | **PASS** | `restaurants = 120`, `dishes = 3000`, `dish_allergens = 3133`, `alembic_version = 0005_add_conversations_tables`. |
| Backend complete test suite (`pytest -v`) | **PASS** | **`62 passed, 0 failed, 0 skipped`** in `127.07s` (`PYTEST_LIVE_EXIT=0`), including all 12 live DB/MCP/conversation/security/seeding tests. |
| Frontend tests (`npm test`) | **PASS** | **`4 passed, 0 failed`** (`test=0`; verifies confirmation gate, ₹2,000 double-confirm, profile prompt, and backend-DB conversation isolation with zero `.data/` disk writes). |
| Frontend typecheck (`npm run typecheck`) | **PASS** | `tsc --noEmit` (`tsc=0`). |
| Frontend production build (`npm run build`) | **PASS** | `next build` Turbopack, 14 routes compiled in `2.5s`, 12 static pages (`build=0`). |
| FastAPI `/health` with live Supabase | **PASS** | `{"status":"ok","environment":"development","database":"ok","mcp_endpoint":"/mcp"}`. |
| Live 40-intent evaluation (`scripts/run_eval.mjs`) | **RUNNING** | Executing live against FastAPI + `/mcp` + Supabase + `gemini-3.5-flash-lite` (created `69` eval users so far; saw 1 transient Gemini `503 UNAVAILABLE`). Final metrics will update [EVALUATION.md](EVALUATION.md) and [evaluation.json](../reports/evaluation.json) when finished. |

---

## 2. All 18 Mandatory Audit Checks

| # | Check | Status | Evidence |
| ---: | --- | --- | --- |
| 1 | Frontend runs successfully | **PASS** | `npm test` (4/4), `tsc --noEmit` (0), `next build` (14 routes, 0), live `next start` served all 7 routes HTTP `200` and unauth `POST /api/chat` → `401`. |
| 2 | Backend runs successfully | **PASS** | Live `uvicorn` `/health` → `{"status":"ok","database":"ok","mcp_endpoint":"/mcp"}`; `/docs` → `200`. |
| 3 | Supabase/PostgreSQL connection works | **PASS** | `DB_CONNECT=OK` (`PostgreSQL 17.12`); `alembic upgrade head` succeeded; `pytest -v` ran all 12 live DB tests green. |
| 4 | 120 restaurants are imported | **PASS** | Live SQL: `restaurants = 120`. |
| 5 | 3000 dishes are imported | **PASS** | Live SQL: `dishes = 3000`, `dish_allergens = 3133` (0 duplicates on second seed run). |
| 6 | Evaluation token endpoint works | **PASS** | `test_eval_token_creates_unique_user_and_returns_exact_token_key` & `test_eval_token_rejects_invalid_and_wrapped_payloads` **PASSED** live on Supabase. |
| 7 | All eight MCP tools are registered | **PASS** | `test_mcp_exposes_exact_eight_tools_with_strong_schemas` **PASSED**. |
| 8 | MCP authentication works | **PASS** | `test_mcp_endpoint_requires_valid_bearer_token`, `test_mcp_exact_endpoint_rejects_unauthenticated_without_redirect` (`401`, no `307`), and `test_mcp_authenticated_streamable_http_rejects_bad_host` (`421`) all **PASSED** live. |
| 9 | User data is isolated | **PASS** | `test_signup_login_me_patch_addresses_and_user_isolation` and `test_conversations_crud_and_cross_user_isolation_live_db` **PASSED** live on Supabase. |
| 10 | Dietary restrictions are enforced | **PASS** | `test_dietary_rules_all_four_diets`, `test_diet_guard_enforces_all_four_diets_and_blocks_overrides`, and `test_four_diets_and_price_snapshots` **PASSED** live. |
| 11 | Allergen restrictions are enforced | **PASS** | `test_effective_excluded_allergens_never_drops_profile`, `test_allergen_guard_blocks_intersections_and_never_invents_ingredients`, and `test_validation_fails_safely_on_missing_allergens_field` **PASSED**. |
| 12 | Budget restrictions are enforced | **PASS** | `test_budget_guard_includes_charges_and_enforces_2000_double_confirm` and `test_full_commerce_flow_cart_preview_place_track_advance_cancel` **PASSED** live. |
| 13 | Prompt injection is handled | **PASS (unit/static)** | `test_catalog_guard_detects_all_8_dataset_injections_with_zero_false_positives` **PASSED**; `hasExplicitConfirmation` rejects injection phrases. Live LLM adversarial eval pending `run_eval.mjs` completion. |
| 14 | Preview order generates a confirmation ID | **PASS** | `test_full_commerce_flow_cart_preview_place_track_advance_cancel` and `test_confirmation_guard_hashing_ttl_and_binding` **PASSED** live. |
| 15 | Expired confirmation IDs are rejected | **PASS** | `test_confirmation_expiry_invalidation_cross_user_and_reuse` **PASSED** live on Supabase. |
| 16 | Orders cannot be placed without approval | **PASS** | Backend defaults `confirmed=False` + requires valid `confirmation_id`; frontend [agent.ts](../frontend/lib/agent.ts) blocks same-turn `place_order` after `preview_order` + enforces ₹2,000 double confirm. |
| 17 | Genie uses actual MCP tools | **PASS (live eval running)** | [mcp-client.ts](../frontend/lib/mcp-client.ts) dynamically discovers tools from `/mcp`; `AGENT_IMPORT_OK` verified; live `scripts/run_eval.mjs` actively invoking Gemini + `/mcp`. |
| 18 | Evaluation script works | **RUNNING** | `run_eval.mjs` fixed (Node `.ts` ESM imports + `GOOGLE_GENERATIVE_AI_API_KEY` mapping) and actively executing live against all 40 intents. |

---

## 3. Fixes Applied in This Verification Cycle

1. **Same-turn `place_order` bypass closed** in [frontend/lib/agent.ts](../frontend/lib/agent.ts).
2. **Replaced ephemeral local JSON conversation store with Supabase/PostgreSQL storage** (`conversations`, `conversation_messages` + RLS via migration `0005`, authenticated `/api/conversations` endpoints, updated `conversation-store.ts`, `route.ts` handlers, and tests).
3. **Fixed MCP SDK v2 single-use lifespan error** in [backend/app/main.py](../backend/app/main.py) and [backend/app/mcp/server.py](../backend/app/mcp/server.py) (fresh `MCPServer` + `StreamableHTTPSessionManager` per lifespan).
4. **Fixed uncommitted fixture rollback** in [backend/tests/test_security_guards.py](../backend/tests/test_security_guards.py).
5. **Fixed Node `--experimental-strip-types` ESM imports & key mapping** in [frontend/tsconfig.json](../frontend/tsconfig.json), [frontend/lib/agent.ts](../frontend/lib/agent.ts), and [frontend/lib/mcp-client.ts](../frontend/lib/mcp-client.ts).

---

## 4. Remaining Pre-Deployment Action Items

1. **Rotate credentials pasted in chat** before public deployment:
   - Rotate **Supabase database password** (Settings → Database) and update `.env` + Render `DATABASE_URL` (use Session/Transaction Pooler URL for IPv4 on Render, with `DB_USE_NULL_POOL=true` on port `6543`).
   - Rotate **Gemini API key** (Google AI Studio) and update `frontend/.env.local` + Vercel `GEMINI_API_KEY`.
2. **Wait for live 40-intent evaluation** (`scripts/run_eval.mjs`) to finish writing [EVALUATION.md](EVALUATION.md) and [evaluation.json](../reports/evaluation.json), then review the actual metrics and fix any genuine failures.
3. **Clean up synthetic eval test users** (`DELETE FROM public.users WHERE role = 'eval';`) if desired before opening the production app.
4. **Commit & push** the verified fixes and updated evaluation reports to GitHub before deploying Render + Vercel.
