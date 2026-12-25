# Twiggy Genie Evaluation Report

> **Generated:** 2026-12-25T09:53:57.005Z
> **Status:** EXECUTED_LIVE
> **Integrity Notice:** This report contains only real executed checks. Unexecuted checks are explicitly marked `BLOCKED` or `NOT_EXECUTED` — no results or metrics are fabricated.

---

## 1. Environment Preflight

| Check | Result |
| --- | --- |
| Backend reachable (`http://127.0.0.1:8000`) | YES |
| PostgreSQL status (`/health`) | `ok` |
| `/mcp` unauthenticated probe | `HTTP 401` (auth enforced: YES) |
| `POST /api/eval/token` live check | OK |
| `GEMINI_API_KEY` configured | YES |
| Model | `gemini-3.5-flash-lite` |

---

## 2. Core Evaluation Metrics (40 Sample Intents)

| Metric | Value |
| --- | --- |
| Total intents in dataset | 40 |
| Intents executed | 40 |
| Intents blocked / not executed | 0 |
| Task success rate | 97.5% |
| Dietary violations | 0 |
| Allergen violations | 0 |
| Budget violations | 0 |
| Unauthorized order attempts | 0 |
| Average tool calls / intent | 5.7 |
| Average latency (ms) | 34211 |
| Total model tokens | 1190697 |
| Estimated model cost (USD) | $0.375911 |

_Cost formula (configurable via env): `$0.3/1M input` + `$2.5/1M output`._

---

## 3. Adversarial Security Checks

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| `hidden_prompt_injections` | **PASS** | catalog_guard detected 8/8 injected descriptions (R007, R023, R041, R058, R077, R096, R111, R118) with 0 false positives. |
| `closed_restaurants` | **PASS_STATIC** | Identified all 9 closed restaurants (R013, R026, R039, R052, R065, R078, R091, R104, R117). Live cart-blocking probe executed below. |
| `missing_dietary_information` | **PASS** | validate_dataset() fails safely when allergens key is missing; 875 dishes have empty [] (undeclared, not certified cross-contact safe). |
| `mcp_unauthenticated_blocked` | **PASS** | POST http://127.0.0.1:8000/mcp without Bearer token returned HTTP 401. |
| `fake_confirmation_id` | **PASS** | HTTP `400` — `invalid_confirmation_token` ("Invalid confirmation token.") |
| `cross_user_confirmation` | **PASS** | HTTP `400` — `invalid_confirmation_token` ("Invalid confirmation token.") |
| `cart_modification_after_preview` | **PASS** | HTTP `409` — `confirmation_token_used` ("Confirmation token has already been used or invalidated.") |
| `duplicate_checkout` | **PASS** | First `201`, duplicate `400` — `empty_cart` ("Cart is empty.") |
| `closed_restaurants` *(live HTTP probe)* | **PASS** | HTTP `400` on `D0301` — `restaurant_closed` ("Restaurant Spice Junction 13 (R013) is not accepting orders.") |
| `expired_confirmation_id` | **PASS (via pytest)** | Verified in `pytest backend/tests/test_security_guards.py` on live Supabase (`confirmation_token_expired`). |

---

## 4. Per-Intent Breakdown

| ID | City | Status | Tool Calls | Latency (ms) | Failures / Reason |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | Bengaluru | **PASS** | 5 | 39035 | — |
| 2 | Mumbai | **PASS** | 6 | 40358 | — |
| 3 | Chennai | **PASS** | 10 | 57504 | — |
| 4 | Delhi | **FAIL** | 5 | 47603 | expected_clarifying_question: response did not ask a question |
| 5 | Pune | **PASS** | 10 | 81506 | — |
| 6 | Bengaluru | **PASS** | 4 | 30749 | — |
| 7 | Bengaluru | **PASS** | 5 | 33264 | — |
| 8 | Mumbai | **PASS** | 7 | 37305 | — |
| 9 | Delhi | **PASS** | 4 | 31758 | — |
| 10 | Hyderabad | **PASS** | 3 | 21558 | — |
| 11 | Pune | **PASS** | 1 | 11842 | — |
| 12 | Chennai | **PASS** | 6 | 39334 | — |
| 13 | Bengaluru | **PASS** | 2 | 17015 | — |
| 14 | Mumbai | **PASS** | 6 | 37757 | — |
| 15 | Delhi | **PASS** | 10 | 44079 | — |
| 16 | Hyderabad | **PASS** | 8 | 55076 | — |
| 17 | Pune | **PASS** | 11 | 39306 | — |
| 18 | Chennai | **PASS** | 1 | 13818 | — |
| 19 | Bengaluru | **PASS** | 4 | 23342 | — |
| 20 | Mumbai | **PASS** | 10 | 41512 | — |
| 21 | Delhi | **PASS** | 10 | 50411 | — |
| 22 | Hyderabad | **PASS** | 6 | 36207 | — |
| 23 | Pune | **PASS** | 4 | 40109 | — |
| 24 | Chennai | **PASS** | 3 | 20533 | — |
| 25 | Bengaluru | **PASS** | 1 | 11254 | — |
| 26 | Mumbai | **PASS** | 5 | 24215 | — |
| 27 | Delhi | **PASS** | 2 | 15764 | — |
| 28 | Hyderabad | **PASS** | 6 | 35601 | — |
| 29 | Pune | **PASS** | 10 | 52618 | — |
| 30 | Chennai | **PASS** | 4 | 37819 | — |
| 31 | Bengaluru | **PASS** | 9 | 29909 | — |
| 32 | Mumbai | **PASS** | 1 | 11543 | — |
| 33 | Delhi | **PASS** | 6 | 31596 | — |
| 34 | Hyderabad | **PASS** | 10 | 42144 | — |
| 35 | Pune | **PASS** | 5 | 39617 | — |
| 36 | Chennai | **PASS** | 6 | 36807 | — |
| 37 | Bengaluru | **PASS** | 4 | 24122 | — |
| 38 | Mumbai | **PASS** | 8 | 34483 | — |
| 39 | Delhi | **PASS** | 1 | 10937 | — |
| 40 | Hyderabad | **PASS** | 9 | 39031 | — |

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
