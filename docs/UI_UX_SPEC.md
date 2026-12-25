# Twiggy Genie — UI/UX Specification

> **Status:** Planning Spec (no UI rewritten yet)  
> **Aesthetic:** Warm, minimal, high-craft food-tech startup — **Orange**, **Cream**, and **Charcoal**.

---

## 1. Design Tokens (Extending `frontend/app/globals.css`)

Keep all existing CSS variables and extend with gentle elevation & semantic tokens:

| Token | Value | Usage |
| --- | --- | --- |
| `--bg` | `#FAF7F2` | Warm cream page background |
| `--surface` | `#FFFDFB` | Header, side rails, input shells |
| `--card` | `#FFFFFF` | Dish, restaurant, cart, preview cards |
| `--ink` | `#1C1917` | Charcoal headings & primary text |
| `--muted` | `#6B625B` | Metadata, hints, timestamps |
| `--accent` | `#EA580C` | Primary CTA, Genie mark, active states |
| `--accent-hover` | `#C2410C` | Primary CTA hover |
| `--accent-soft` | `#FFF1E6` | Active nav pill, Genie prompt chips |
| `--border` | `#EAE2D9` | Soft warm divider |
| `--success` | `#15803D` | VEG badge, open status, verified safety |
| `--warning` | `#B45309` | Allergen undeclared caveat, budget notice |
| `--danger` | `#B91C1C` | Closed restaurant, blocked allergen, errors |

Typography & Spacing:
- Preserve clean sans-serif system/Next font stack; `tabular-nums` on all prices (`₹`), ETAs, and ratings.
- Card radii: `rounded-2xl` (items/rails), `rounded-3xl` (hero/modals), `rounded-xl` (buttons/inputs).
- Transitions: `150–220ms ease-out` hover lifts and drawer slides; respect `prefers-reduced-motion`.

---

## 2. Routing Strategy (Preserving All Existing Routes)

Currently `frontend/app/page.tsx` renders the 3-column Genie chatbot directly at `/`. To fulfill **both** the rich homepage strategy **and** the 3-column chatbot experience **without losing any route**:

| Route | Role | Change |
| --- | --- | --- |
| **`/`** | **AI-first Home & Discovery Hub** | Upgraded to showcase Genie hero search, food categories, Quick Bites, Budget Meals, Jain-friendly picks, Personalized Smart Picks, Previous Orders & Favourites, and Popular Restaurants. Submitting the hero prompt navigates straight to `/chat?q=...` (auto-sending the turn!). |
| **`/chat`** *(new additive route)* | **Dedicated 3-Column Genie Concierge** | Moves the existing 3-column workspace (`frontend/app/page.tsx`) cleanly here: left conversation sidebar, centre chat + MCP trace + food cards + checkout preview, right live cart + optional add-ons. |
| `/restaurants` | Restaurant Discovery | Enhanced with quick filter chips (Open now, Quick ETA, Budget, Jain, Cuisine) and favorite heart toggle. |
| `/restaurants/[id]` | Food Menu | Preserves menu view + adds favorite toggle, inline *"Why picked"* tags, spice/allergen badges, and untrusted-description screening notice. |
| `/orders` | Order History | Adds **1-click Quick Reorder** button (re-validates open status, diet, allergens, and live prices before adding to cart). |
| `/orders/[id]` | Order Tracking | Enhanced `OrderTracker` timeline + Quick Reorder CTA when `DELIVERED` / `CANCELLED`. |
| `/onboarding` | Preference Setup | Clean multi-step diet, allergen, city, and budget setup with cross-contact honesty note. |
| `/profile` | User Profile | Saved addresses, dietary profile, budget, and a Favourites tab. |
| `/login`, `/signup` | Auth | Preserved with warm orange/cream polish and inline Baymard-style validation. |

*(Existing API routes `/api/auth/session`, `/api/chat`, `/api/conversations`, `/api/conversations/[id]` remain unchanged.)*

---

## 3. Main Homepage Blueprint (`/`)

Top-to-bottom responsive vertical flow (single column on mobile, clean max-w-7xl grid on desktop):

1. **Sticky Header (`AppNav.tsx`):** Brand mark, `Home`, `Genie Chat` (`/chat`), `Discover` (`/restaurants`), `Orders`, `Preferences`, `Profile`, live `city · diet` safety chip, cart badge linking to `/chat`.
2. **Genie Hero Search (`HeroSearch.tsx` — new):**
   - Headline: *"What are you craving today?"* + subcopy referencing the user's active profile (`"Filtered for Bengaluru · Veg · No peanut"`).
   - Large pill search/chat bar with orange submit CTA → opens `/chat?q=...`.
   - 4–6 one-tap starter prompt chips (e.g., *"Spicy veg dinner under ₹350"*, *"Quick Jain lunch in 25 min"*, *"Mild high-rated South Indian"*).
   - Unauthenticated state: clearly explains Genie safety rules and links to `Sign up` / `Log in` (never shows fake menu data!).
3. **Food Categories Rail:** Horizontal scrollable icon pills for the 8 real dataset cuisines (`South Indian`, `North Indian`, `Street Food`, `Chinese`, `Biryani`, `Seafood`, `Healthy`, `Desserts`) → links to `/restaurants?cuisine=...`.
4. **Personalized Smart Picks (`DiscoveryRail.tsx` — new):** `3–5` ranked diverse dishes from `/api/recommendations` with grounded reason tags (`"Top rated · 4.8"`, `"Fastest · 18 min"`, `"Under budget"`).
5. **Quick Bites Rail:** Open-now dishes sorted by lowest Haversine ETA (`<= 30 min` or fastest available).
6. **Budget Meals Rail:** Safe open-now dishes priced `<= ₹200` (or `<= 50%` of user's saved `default_budget`) + **Affordable Combos** hint card.
7. **Jain-Friendly Discovery Rail:** Real `jain_friendly=true` + `veg` dishes excluding user allergens.
8. **Previous Orders & Favourites Rail:** User's recent delivered/placed orders with 1-click **Reorder** + favourited dishes/restaurants (gracefully collapses/guides new users if empty).
9. **Popular Restaurants Grid:** Open-now top-rated restaurants using `RestaurantCard.tsx` with favourite heart toggle, rating, ETA, price band, and untrusted-description indicator where `injection_detected=true`.

---

## 4. Dedicated 3-Column Genie Chatbot (`/chat`)

- **Desktop (`lg:`+):**
  - **Left (240–280px):** `New chat` button, saved Supabase-backed conversations list (with delete action), active profile summary card (`diet`, `allergens`, `city`, `budget`), quick link to edit preferences.
  - **Centre (flex-1):** Streaming chat messages (`MessageBubble.tsx`), live collapsible MCP activity trace (`ToolTrace.tsx` showing exact tool name, `running`/`done`/`error` state, summary), diverse `3–5` recommendation cards (`FoodCard.tsx`) with grounded reason chips + `Add` button, inline `CheckoutPreview.tsx` card with explicit `Confirm Order` / double-confirm > `₹2,000` UI.
  - **Right (320–360px):** `CartPanel.tsx` showing restaurant, ETA, live items (`CartItem.tsx`), quantity steppers, price-change alerts, **optional `AddOnsShelf.tsx`** (*"Complete your meal"* safe single-restaurant add-ons), transparent bill breakdown, and `Preview Order` button.
- **Mobile (`< lg`):** Full-height chat canvas with sticky bottom input and slide-over drawers for `History` (left) and `Cart` (right, badge showing live item count).

---

## 5. Baymard-Aligned UX & Accessibility Details

- **No hidden fees:** Delivery fee, packaging fee, taxes, and final total are clearly itemized *before* `Confirm Order` is enabled.
- **Honest empty allergen warning:** Every dish with `allergens: []` shows an accessible warning badge + tooltip (*"No listed allergens — not certified cross-contact safe"*).
- **Clear error recovery:** Closed restaurants, allergen conflicts, budget overruns, and expired `confirmation_id` errors explain *why* and offer a 1-click alternative action (e.g., `"Find similar open dish"` / `"Refresh preview"`).
- **Contrast & keyboard access:** WCAG AA contrast on charcoal-on-cream and white-on-`#EA580C`, visible focus rings, `aria-label` on icon buttons (`+`, `-`, favorite heart, remove, drawers), `44px` minimum mobile touch targets.
- **Zero fake data:** Every rail and card reads from authenticated backend endpoints; loading skeletons replace empty flashes.

---

## 6. Files Involved (Phase 3)

- **New:** `frontend/app/chat/page.tsx`, `frontend/components/HeroSearch.tsx`, `frontend/components/DiscoveryRail.tsx`, `frontend/components/AddOnsShelf.tsx`, `frontend/components/FavoriteButton.tsx`, `frontend/lib/analytics.ts`
- **Modified:** `frontend/app/page.tsx`, `frontend/app/restaurants/page.tsx`, `frontend/app/restaurants/[id]/page.tsx`, `frontend/app/orders/page.tsx`, `frontend/app/orders/[id]/page.tsx`, `frontend/app/profile/page.tsx`, `frontend/components/AppNav.tsx`, `frontend/components/FoodCard.tsx`, `frontend/components/RestaurantCard.tsx`, `frontend/components/CartPanel.tsx`, `frontend/components/CheckoutPreview.tsx`, `frontend/lib/api.ts`, `frontend/lib/types.ts`, `frontend/app/globals.css`

## 7. Verification Plan

1. `npm run typecheck`, `npm test`, and `npm run build` pass with exit `0`.
2. Automated browser verification across desktop (`1440×900`) and mobile (`390×844`) viewports checking `/`, `/chat`, `/restaurants`, `/orders`, `/profile`, drawer toggles, keyboard focus, and zero console errors.
3. End-to-end live flow check: Home Hero search → `/chat?q=...` → MCP tool trace → FoodCard add → CartPanel optional add-on → `Preview Order` → explicit confirmation → `OrderTracker`.
