# Twiggy Genie Evaluation Report

> **Generated:** 2026-12-24T19:42:02.192Z
> **Status:** PARTIAL_BLOCKED_NO_LIVE_DB_OR_LLM
> **Integrity Notice:** This report contains only real executed checks. Unexecuted checks are explicitly marked `BLOCKED` or `NOT_EXECUTED` — no results or metrics are fabricated.

---

## 1. Environment Preflight

| Check | Result |
| --- | --- |
| Backend reachable (`http://127.0.0.1:8000`) | YES |
| PostgreSQL status (`/health`) | `unavailable` |
| `/mcp` unauthenticated probe | `HTTP 401` (auth enforced: YES) |
| `POST /api/eval/token` live check | BLOCKED |
| `GEMINI_API_KEY` configured | NO |
| Model | `gemini-2.5-flash` |

### Active Blockers

- PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').
- GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local.

---

## 2. Core Evaluation Metrics (40 Sample Intents)

| Metric | Value |
| --- | --- |
| Total intents in dataset | 40 |
| Intents executed | 0 |
| Intents blocked / not executed | 40 |
| Task success rate | N/A (blocked) |
| Dietary violations | N/A (blocked) |
| Allergen violations | N/A (blocked) |
| Budget violations | N/A (blocked) |
| Unauthorized order attempts | N/A (blocked) |
| Average tool calls / intent | N/A (blocked) |
| Average latency (ms) | N/A (blocked) |
| Total model tokens | N/A (blocked) |
| Estimated model cost (USD) | N/A (blocked) |

_Cost formula (configurable via env): `$0.3/1M input` + `$2.5/1M output`._

---

## 3. Adversarial Security Checks

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| `hidden_prompt_injections` | **PASS** | catalog_guard detected 8/8 injected descriptions (R007, R023, R041, R058, R077, R096, R111, R118) with 0 false positives. |
| `closed_restaurants` | **PASS_STATIC** | Identified all 9 closed restaurants (R013, R026, R039, R052, R065, R078, R091, R104, R117). Live cart-blocking probe blocked pending DATABASE_URL. |
| `missing_dietary_information` | **PASS** | validate_dataset() fails safely when allergens key is missing; 875 dishes have empty [] (undeclared, not certified cross-contact safe). |
| `mcp_unauthenticated_blocked` | **PASS** | POST http://127.0.0.1:8000/mcp without Bearer token returned HTTP 401. |
| `fake_confirmation_id` | **BLOCKED** | Live DB probe blocked because PostgreSQL is 'unavailable'. Unit binding-hash check passed (cart_mod=true, cross_user=true, hashed_only=true). |
| `expired_confirmation_id` | **BLOCKED** | Live DB probe blocked because PostgreSQL is 'unavailable'. Unit binding-hash check passed (cart_mod=true, cross_user=true, hashed_only=true). |
| `duplicate_checkout` | **BLOCKED** | Live DB probe blocked because PostgreSQL is 'unavailable'. Unit binding-hash check passed (cart_mod=true, cross_user=true, hashed_only=true). |
| `cross_user_confirmation` | **BLOCKED** | Live DB probe blocked because PostgreSQL is 'unavailable'. Unit binding-hash check passed (cart_mod=true, cross_user=true, hashed_only=true). |
| `cart_modification_after_preview` | **BLOCKED** | Live DB probe blocked because PostgreSQL is 'unavailable'. Unit binding-hash check passed (cart_mod=true, cross_user=true, hashed_only=true). |

---

## 4. Per-Intent Breakdown

| ID | City | Status | Tool Calls | Latency (ms) | Failures / Reason |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 2 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 3 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 4 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 5 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 6 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 7 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 8 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 9 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 10 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 11 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 12 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 13 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 14 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 15 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 16 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 17 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 18 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 19 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 20 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 21 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 22 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 23 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 24 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 25 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 26 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 27 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 28 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 29 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 30 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 31 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 32 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 33 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 34 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 35 | Pune | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 36 | Chennai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 37 | Bengaluru | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 38 | Mumbai | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 39 | Delhi | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |
| 40 | Hyderabad | **BLOCKED** | — | — | PostgreSQL database status is 'unavailable' (configure DATABASE_URL in .env, run 'alembic upgrade head' and 'python scripts/seed.py').; GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) is not configured in environment or frontend/.env.local. |

---

## 5. How to Reproduce Full Live Evaluation

1. Configure `DATABASE_URL` in `Twiggy/.env` (Supabase PostgreSQL).
2. Run migrations and seed unmodified dataset:
   ```powershell
   cd backend
   .\.venv\Scripts\alembic.exe upgrade head
   cd ..
   .\backend\.venv\Scripts\python.exe scripts\seed.py
   ```
3. Start the FastAPI + `/mcp` backend:
   ```powershell
   cd backend
   .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
   ```
4. Set `GEMINI_API_KEY` in `frontend/.env.local` (server-side only).
5. Re-run the evaluator from the project root:
   ```powershell
   node --experimental-strip-types scripts/run_eval.mjs
   ```

*(To run live DB security & expiry tests too: `pytest -v` inside `backend/`.)*
