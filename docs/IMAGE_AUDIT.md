# Twiggy Genie — Phase 4 Food Image Integration Audit

> **Status:** Fallback-complete & zero broken images — **10 verified raster photos** + **24 verified original SVGs** on disk; **46 individual base dish `.jpg` files pending**
> **Original Dataset:** Untouched (`backend/data/restaurants.json`: `120` restaurants; `backend/data/dishes.json`: `3,000` dishes; `0` image URLs).
> **Integrity Rule:** Never invent image files, URLs, restaurant logos/interiors, or photographer credits. Never allow Gemini/LLMs to supply or generate image URLs.

---

## 1. All 3,000 Dish Records Tested via `getDishImage()`

Source verified via `node --experimental-strip-types scripts/full_image_ui_audit.mjs` against `backend/data/dishes.json` and `backend/data/restaurants.json` (which match the seeded PostgreSQL catalog `120` restaurants / `3,000` dishes with identical original IDs):

| Metric | Live Disk Count | Manifest Mapping (Once 46 Photos Added) |
| --- | ---: | ---: |
| Total dish records tested | **3,000** | **3,000** |
| Exact base/Regular/Special/Large dish photo matches | **0** *(files pending)* | **2,391** |
| Representative `(Combo)` dish photo matches (disclosed) | **0** *(falls back to cuisine w/ disclosure)* | **609** |
| Cuisine fallback matches (verified local `.jpg`) | **3,000** | 0 *(fallback ready)* |
| Default food fallback matches (`/images/dishes/default-food.jpg`) | **0** | 0 *(fallback ready)* |
| Missing images without valid fallback | **0** | **0** |
| Wrong cuisine mappings | **0** | **0** |
| Combo dishes lacking representative disclosure | **0** | **0** |
| Images / alt text implying allergen safety | **0** | **0** |
| Empty `alt` attributes | **0** | **0** |

## 2. All 120 Restaurants Tested via `getRestaurantImage()`

| Metric | Result |
| --- | ---: |
| Restaurants tested | **120 / 120** |
| Broken image paths | **0** |
| Wrong cuisine mappings | **0** |
| Invented logos / storefronts / interiors (`public/images/restaurants/`) | **0** (`isActualRestaurantPhoto: false` on all 120) |

---

## 3. Current Local Asset Inventory (`34` Files on Disk)

| Folder | Verified Files on Disk | Total KB | Policy / Notes |
| --- | ---: | ---: | --- |
| `public/images/hero/` | `2` (`genie-hero-table.jpg`, `hero-pattern.svg`) | `173.0 KB` raster | Hero photo compressed via MozJPEG; served as `AVIF` (`79.2 KB` desktop / `24.4 KB` mobile) |
| `public/images/cuisines/` | `8` (`*.jpg`) | `783.3 KB` | All 8 dataset cuisines verified (`960×720`, `83.7–108.7 KB` each) |
| `public/images/dishes/` | `1` (`default-food.jpg`) | `94.0 KB` | Default fallback verified (`960×720`); `46` individual base dish `.jpg`s pending |
| `public/images/restaurants/` | `0` | `0 KB` | Reserved strictly for verified real restaurant photos (never fake logos/interiors) |
| `public/images/brand/` | `5` (`*.svg`) | SVG | `twiggy-wordmark.svg`, `twiggy-favicon.svg`, `genie-avatar.svg`, `ai-assistant-icon.svg`, `brand-illustration.svg` |
| `app/icon.svg` | `1` (`icon.svg`) | SVG | Next.js App Router favicon route |
| `public/images/illustrations/` | `9` (`promo-genie.svg` + 8 `cuisines/*.svg`) | SVG | Original orange/cream/charcoal editorial artwork |
| `public/images/states/` | `8` (`*.svg`) | SVG | `empty-cart`, `order-placed`, `no-results`, `order-success`, `delivery-progress`, `network-error`, `restaurant-unavailable`, `checkout-error` |

---

## 4. Component Adoption & Safeguards Verified

All food and restaurant UI surfaces route through the reusable image wrappers:

- **`<DishImage />` (`frontend/components/DishImage.tsx`)** used in:
  - `FoodCard.tsx` (homepage rails, restaurant menus, `/chat` recommendations, favourites drawer)
  - `CompareTray.tsx` (side-by-side dish comparison modal)
  - `GenieWelcomeHub.tsx` (`/chat` concierge welcome rails)
- **`<RestaurantImage />` (`frontend/components/RestaurantImage.tsx`)** used in:
  - `RestaurantCard.tsx` (homepage, `/restaurants`, `/chat` `search_restaurants` cards)
  - `app/restaurants/[id]/page.tsx` (full-bleed detail hero)

Safeguards confirmed in code:
- Next.js `<Image>` with `formats: ["image/avif", "image/webp"]`, responsive `sizes`, `decoding="async"`, `loading="lazy"` below the fold (only primary hero preloaded).
- Fixed **`aspect-[4/3]`** containers prevent layout shift (`CLS`).
- Shimmer loading skeletons + multi-step runtime `onError` fallback (`dish → cuisine → default → styled SVG placeholder`), producing **zero broken image icons**.
- `sanitizeLocalImagePath()` blocks `http://`, `https://`, `//`, `data:`, `javascript:`, and `..` traversal paths.
- `frontend/lib/genie-prompt.ts` explicitly instructs Gemini never to supply or generate image URLs.
- Image attribution is read strictly from `frontend/src/data/image-credits.json` (`10` verified entries with full attribution, `53` unverified entries honestly set to `null`).

---

## 5. Pending Individual Base Dish Photographs (`46` Unpopulated Slots)

All 46 base dish names are accurately mapped in `frontend/src/data/dish-image-map.json` with `verified: false` (disk exists: `0/46`) and `null` credits in `frontend/src/data/image-credits.json`. Every dish currently resolves cleanly to its verified cuisine photograph with representative disclosure:

| # | Expected Local Path | Base Dish | Cuisine | Status |
| ---: | --- | --- | --- | --- |
| 1 | `/images/dishes/aloo-paratha.jpg` | Aloo Paratha | North Indian | PENDING |
| 2 | `/images/dishes/bhel-puri.jpg` | Bhel Puri | Street Food | PENDING |
| 3 | `/images/dishes/butter-chicken.jpg` | Butter Chicken | North Indian | PENDING |
| 4 | `/images/dishes/chettinad-chicken.jpg` | Chettinad Chicken | South Indian | PENDING |
| 5 | `/images/dishes/chicken-kathi-roll.jpg` | Chicken Kathi Roll | Street Food | PENDING |
| 6 | `/images/dishes/chilli-paneer.jpg` | Chilli Paneer | Chinese | PENDING |
| 7 | `/images/dishes/chocolate-brownie.jpg` | Chocolate Brownie | Desserts | PENDING |
| 8 | `/images/dishes/chole-bhature.jpg` | Chole Bhature | North Indian | PENDING |
| 9 | `/images/dishes/crab-masala.jpg` | Crab Masala | Seafood | PENDING |
| 10 | `/images/dishes/dabeli.jpg` | Dabeli | Street Food | PENDING |
| 11 | `/images/dishes/dal-makhani.jpg` | Dal Makhani | North Indian | PENDING |
| 12 | `/images/dishes/egg-biryani.jpg` | Egg Biryani | Biryani | PENDING |
| 13 | `/images/dishes/egg-fried-rice.jpg` | Egg Fried Rice | Chinese | PENDING |
| 14 | `/images/dishes/fish-fry.jpg` | Fish Fry | Seafood | PENDING |
| 15 | `/images/dishes/fruit-custard.jpg` | Fruit Custard | Desserts | PENDING |
| 16 | `/images/dishes/grilled-chicken-bowl.jpg` | Grilled Chicken Bowl | Healthy | PENDING |
| 17 | `/images/dishes/gulab-jamun.jpg` | Gulab Jamun | Desserts | PENDING |
| 18 | `/images/dishes/hyderabadi-chicken-biryani.jpg` | Hyderabadi Chicken Biryani | Biryani | PENDING |
| 19 | `/images/dishes/idli-sambar.jpg` | Idli Sambar | South Indian | PENDING |
| 20 | `/images/dishes/jeera-rice.jpg` | Jeera Rice | North Indian | PENDING |
| 21 | `/images/dishes/kadai-paneer.jpg` | Kadai Paneer | North Indian | PENDING |
| 22 | `/images/dishes/kung-pao-chicken.jpg` | Kung Pao Chicken | Chinese | PENDING |
| 23 | `/images/dishes/lemon-rice.jpg` | Lemon Rice | South Indian | PENDING |
| 24 | `/images/dishes/masala-dosa.jpg` | Masala Dosa | South Indian | PENDING |
| 25 | `/images/dishes/medu-vada.jpg` | Medu Vada | South Indian | PENDING |
| 26 | `/images/dishes/millet-khichdi.jpg` | Millet Khichdi | Healthy | PENDING |
| 27 | `/images/dishes/mutton-biryani.jpg` | Mutton Biryani | Biryani | PENDING |
| 28 | `/images/dishes/mysore-masala-dosa.jpg` | Mysore Masala Dosa | South Indian | PENDING |
| 29 | `/images/dishes/paneer-biryani.jpg` | Paneer Biryani | Biryani | PENDING |
| 30 | `/images/dishes/paneer-butter-masala.jpg` | Paneer Butter Masala | North Indian | PENDING |
| 31 | `/images/dishes/paneer-tikka-salad.jpg` | Paneer Tikka Salad | Healthy | PENDING |
| 32 | `/images/dishes/pani-puri.jpg` | Pani Puri | Street Food | PENDING |
| 33 | `/images/dishes/pav-bhaji.jpg` | Pav Bhaji | Street Food | PENDING |
| 34 | `/images/dishes/peanut-chikki.jpg` | Peanut Chikki | Desserts | PENDING |
| 35 | `/images/dishes/prawn-curry.jpg` | Prawn Curry | Seafood | PENDING |
| 36 | `/images/dishes/quinoa-salad.jpg` | Quinoa Salad | Healthy | PENDING |
| 37 | `/images/dishes/rasmalai.jpg` | Rasmalai | Desserts | PENDING |
| 38 | `/images/dishes/rava-upma.jpg` | Rava Upma | South Indian | PENDING |
| 39 | `/images/dishes/rogan-josh.jpg` | Rogan Josh | North Indian | PENDING |
| 40 | `/images/dishes/schezwan-fried-rice.jpg` | Schezwan Fried Rice | Chinese | PENDING |
| 41 | `/images/dishes/sprouts-chaat.jpg` | Sprouts Chaat | Healthy | PENDING |
| 42 | `/images/dishes/vada-pav.jpg` | Vada Pav | Street Food | PENDING |
| 43 | `/images/dishes/veg-dum-biryani.jpg` | Veg Dum Biryani | Biryani | PENDING |
| 44 | `/images/dishes/veg-hakka-noodles.jpg` | Veg Hakka Noodles | Chinese | PENDING |
| 45 | `/images/dishes/veg-manchurian.jpg` | Veg Manchurian | Chinese | PENDING |
| 46 | `/images/dishes/veg-thali-coastal.jpg` | Veg Thali (Coastal) | Seafood | PENDING |

---

## 6. How to Add Verified Dish Photos Later

1. Place licensed/verified photographs in `frontend/public/images/dishes/` matching the exact filenames above.
2. Run `node scripts/optimize_images.mjs` inside `frontend/` to compress with MozJPEG.
3. Fill real `source`, `photographer`, `sourcePage`, and `license` fields in `frontend/src/data/image-credits.json`, and set `verified: true` / `status: "verified"` in both JSON manifests.
4. Re-run `node --experimental-strip-types scripts/full_image_ui_audit.mjs` and `npm test` to confirm exact/combo match counts update automatically.
