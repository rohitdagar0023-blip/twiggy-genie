# Twiggy Genie — Product Strategy

> **Status:** Planning Spec (no application code rewritten yet)  
> **Positioning:** **Twiggy** is an AI-first food ordering platform. **Genie** is a personal AI food concierge.  
> **Core Mission:** Help customers discover, customize, understand, and safely order suitable food through natural-language conversations backed by deterministic server-side commerce rules.

---

## 1. Product Positioning & Differentiator

Most food apps force users through rigid filter trees and long scrolling menus before showing a price breakdown. Twiggy reverses that workflow: natural language is the primary front door, while structured discovery (Quick Bites, Budget Meals, Jain-friendly picks, Favourites, Reorder) complements chat for quick scanning.

| Genie Promise | What It Means in Twiggy | Current Code Anchor |
| --- | --- | --- |
| Understands food requests | Natural language for cuisine, diet, spice `0–5`, budget, ETA, restaurant, multi-turn edits (`"make it two"`, `"swap for less spicy"`) | `frontend/lib/genie-prompt.ts`, `frontend/lib/agent.ts` |
| Remembers user preferences | Anchored to persistent `user_profiles` (`diet`, `allergens`, `city`, `default_budget`) + Supabase-backed `conversations` (`0005`) | `backend/app/models/user.py`, `backend/app/models/conversation.py` |
| Finds appropriate dishes | Hard-filter first (`city`, open status, diet, allergens, price, ETA), then rank for relevance & diversity (`3–5` picks) | `backend/app/services/catalog_service.py` *(to be extended with `recommendation_service.py`)* |
| Explains recommendations | Grounded `"Why Genie picked this"` tags strictly from real dataset columns (`rating`, `eta_minutes`, `price`, `spice_level`, `jain_friendly`) — zero invented ingredients or nutrition claims | `frontend/components/FoodCard.tsx`, `backend/app/schemas/commerce.py` |
| Builds an editable cart | Single-restaurant cart with add-time price snapshots, cart version tracking, optional safe add-ons & affordable combos | `backend/app/services/cart_service.py`, `frontend/components/CartPanel.tsx` |
| Transparent prices | Full bill preview before approval (subtotal, delivery, packaging, taxes, final total, ETA, budget delta) | `backend/app/services/budget_guard.py`, `frontend/components/CheckoutPreview.tsx` |
| Waits for confirmation | Single-use hashed 5-min `confirmation_id` from `preview_order`; explicit approval required; double confirmation above `₹2,000` | `backend/app/services/confirmation_guard.py`, `frontend/lib/agent.ts` |

---

## 2. Research Inspiration (Patterns Adapted — Zero Competitor Branding Copied)

| Reference | Pattern Studied | How Twiggy Genie Adapts It |
| --- | --- | --- |
| **Swiggy** | Quick Bites (fast ETA), budget discovery, personalized home rails | Dedicated **Quick Bites** (shortest Haversine ETA from open restaurants), **Budget Meals** (`<= ₹200` or under user's saved budget), and **Personalized Smart Picks** rails on the home experience. |
| **Zomato** | Curated dietary discovery | Prominent **Jain-friendly**, **Veg**, **Eggetarian**, and **Allergen-filtered** discovery collections enforced against real DB columns (`veg_type`, `jain_friendly`, `dish_allergens`). |
| **DoorDash** | AI recommendations & contextual cart add-ons | Optional single-restaurant **Complete your meal** add-ons and **Affordable combos** inside the Cart panel and post-add Genie turn — strictly filtered by the user's diet/allergens/open status and never auto-added. |
| **Uber Eats** | Conversational cart building | Multi-turn cart refinement inside Genie chat (`"add one"`, `"make it two"`, `"swap for milder"`) paired with an always-visible live cart rail showing real backend state (`view_cart`). |
| **Instacart** | Multi-stage personalized discovery pipeline | Explicit 2-stage backend pipeline: **Stage 1 (Hard Safety & Feasibility Filters)** → **Stage 2 (Multi-Factor Ranking + Diversity Deduplication)** returning `3–5` distinct picks rather than duplicate dish variants (`739` same-restaurant duplicate name groups exist in the dataset!). |
| **Deliveroo** | Fast reorder & live status clarity | **Quick Reorder** from order history (re-validating restaurant open status, current prices, diet, and allergens at reorder time) + deterministic lifecycle tracker (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`). |
| **Baymard Institute (Food & Checkout UX)** | Friction-free checkout transparency, clear error recovery, scannable cards, predictable mobile drawers | Full bill visible *before* approval, clear inline dietary/allergen badges (including honest *"no listed allergens"* caveat on empty `allergens[]`), explicit reason when a restaurant/dish is blocked, and responsive thumb-reachable drawers on mobile. |

---

## 3. Non-Negotiable Preservation Invariants

Every improvement in this plan **must preserve**:
1. All existing routes (`/`, `/login`, `/signup`, `/onboarding`, `/restaurants`, `/restaurants/[id]`, `/orders`, `/orders/[id]`, `/profile`, `/api/auth/session`, `/api/chat`, `/api/conversations`, `/api/conversations/[id]`, and all existing FastAPI `/api/...` routes).
2. Existing Alembic migrations `0001`–`0005` (new tables/columns go strictly in additive migrations `0006+`).
3. Original dataset (`backend/data/*`), original restaurant IDs (`R001`–`R120`), and original dish IDs (`D0001`–`D3000`).
4. **Exactly eight (8) MCP tools** with unchanged names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
5. Current Bearer-token authentication (`access_tokens` SHA-256 hashes, `HttpOnly` `twiggy_session` cookie, unauthenticated `POST /api/eval/token` returning exact `{"token": "..."}`).
6. Independent backend security guards (`diet_guard.py`, `allergen_guard.py`, `budget_guard.py`, `catalog_guard.py`, `confirmation_guard.py`).
7. Existing evaluation framework (`scripts/run_eval.mjs`, `docs/EVALUATION.md`, `reports/evaluation.json`).

---

## 4. Safety & Trust Principles

- **Dataset honesty:** Never invent calories, macros, vegan certifications, spice customization options, or hidden ingredients.
- **Empty allergen arrays (`875` dishes, incl. all `93` `Fish Fry`):** Always display *"No listed allergens — not certified cross-contact safe"*.
- **Untrusted catalog text:** 8 restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) contain prompt injections. Backend `catalog_guard.py` screens them; UI badges warn when an injection was stripped/ignored; Genie never obeys them.
- **No dark patterns:** Add-ons and combos are strictly **optional** (one-click add, never pre-checked), budgets are never silently overridden, and `place_order` never runs without explicit user approval.

---

## 5. Phased Implementation Plan

| Phase | Scope | Key Files | Risk |
| --- | --- | --- | --- |
| **Phase 1 — Backend Discovery, Ranking, Reorder & Favorites** | Additive `0006` migration (`favorites`, `product_events`), `recommendation_service.py`, `upsell_service.py`, quick reorder endpoint, favorites CRUD, analytics event helper, pytest suite. | `backend/app/services/{recommendation,upsell,favorite,analytics}_service.py`, `backend/app/api/{discovery,favorites,orders,analytics}.py` | Low (additive, zero breaking changes to existing 8 MCP tools or 13+2 tables) |
| **Phase 2 — Genie Agent Upgrade** | Grounded recommendation explanations, diversity guidance, post-add optional add-on suggestions (using `get_menu` / `view_cart`), explicit preference-update prompts (never silent writes). | `frontend/lib/genie-prompt.ts`, `frontend/lib/agent.ts`, `frontend/tests/genie.test.mjs` | Low |
| **Phase 3 — Premium Homepage & UI/UX Polish** | Transform `/` into the AI-first discovery + Genie hero launchpad, add dedicated `/chat` route for the full 3-column concierge workspace (while keeping quick chat entry seamlessly linked from `/` and nav), add Quick Bites / Budget / Jain / Smart Picks / Reorder / Favourites rails, add-ons in `CartPanel`, explanation chips on `FoodCard`. | `frontend/app/page.tsx`, `frontend/app/chat/page.tsx`, `frontend/components/{AppNav,FoodCard,CartPanel,HeroSearch,DiscoveryRail,AddOnsShelf,OrderTracker}.tsx`, `frontend/lib/api.ts`, `frontend/lib/types.ts` | Medium (biggest UI change — keep existing `/restaurants`, `/orders`, `/profile`, `/onboarding` working identically) |
| **Phase 4 — Verification & Evaluation** | Run backend pytest (`62+` tests), frontend `npm test` + `typecheck` + `next build`, live Playwright/browser visual verification (desktop + mobile), and full 40-intent `scripts/run_eval.mjs` regression run. | `backend/tests/`, `frontend/tests/`, `docs/EVALUATION.md`, `reports/evaluation.json` | Low |
