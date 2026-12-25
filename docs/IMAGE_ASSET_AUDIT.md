# Twiggy Genie — Complete Image & UI Asset Audit

> Generated honestly from live automated verification via `frontend/scripts/full_image_ui_audit.mjs`, `frontend/tests/images.test.mjs`, `tsc --noEmit`, `next build`, and real Chromium desktop/mobile audits.

---

## Executive Summary

| Metric | Value | Status |
| --- | ---: | --- |
| **Total local assets on disk (`public/images/` + `app/icon.svg`)** | **34** (`10` raster + `24` SVGs) | PASS |
| **Optimized raster library total (`public/images/`)** | **1,050.3 KB** (down from `7,896.8 KB`, `−86.7%`) | PASS |
| **Original SVG library total (`public/images/`)** | **23.1 KB** (`23` files + `app/icon.svg`) | PASS |
| **Unique static `/images/...` references scanned in code** | **32** | PASS |
| **Broken image paths (code & manifests)** | **0** | PASS |
| **External `http://` / `https://` image URLs in TSX or SVGs** | **0** | PASS |
| **Missing `alt` attributes on real JSX `<img>` / `<Image>` tags** | **0** | PASS |
| **Original dataset dishes tested through `getDishImage()`** | **3,000 / 3,000** | PASS |
| **Original dataset restaurants tested through `getRestaurantImage()`** | **120 / 120** | PASS |
| **Dishes missing a valid local fallback** | **0** | PASS |
| **Wrong cuisine mappings (dishes & restaurants)** | **0** | PASS |
| **Combo dishes lacking representative disclosure** | **0** | PASS |
| **Images/alt/disclosures implying allergen safety** | **0** | PASS |
| **Fake restaurant logos or interiors (`public/images/restaurants/`)** | **0** (`isActualRestaurantPhoto: false` on 120/120) | PASS |

---

## 1. Total Verified Assets on Disk (34 Total)

### Raster Food & Hero Photography (10 Verified, MozJPEG Optimized + Served as AVIF/WebP)

| Path | Dimensions | Source KB | Notes |
| --- | --- | ---: | --- |
| `/images/hero/genie-hero-table.jpg` | `1344×756` | `173.0 KB` | Primary homepage hero (`priority`, `fetchPriority="high"`, `79.2 KB` AVIF at `1440w`, `24.4 KB` AVIF at `640w`) |
| `/images/cuisines/biryani.jpg` | `960×720` | `107.7 KB` | Representative cuisine fallback (`5.3 KB` AVIF at `256w`) |
| `/images/cuisines/chinese.jpg` | `960×720` | `96.1 KB` | Representative cuisine fallback |
| `/images/cuisines/desserts.jpg` | `960×720` | `83.7 KB` | Representative cuisine fallback |
| `/images/cuisines/healthy.jpg` | `960×720` | `108.7 KB` | Representative cuisine fallback |
| `/images/cuisines/north-indian.jpg` | `960×720` | `108.5 KB` | Representative cuisine fallback |
| `/images/cuisines/seafood.jpg` | `960×720` | `89.4 KB` | Representative cuisine fallback |
| `/images/cuisines/south-indian.jpg` | `960×720` | `83.9 KB` | Representative cuisine fallback (`4.3 KB` AVIF at `256w`) |
| `/images/cuisines/street-food.jpg` | `960×720` | `105.4 KB` | Representative cuisine fallback |
| `/images/dishes/default-food.jpg` | `960×720` | `94.0 KB` | Default food fallback (`21.9 KB` AVIF at `640w`) |

### Original Custom SVG Brand, Illustration & State Assets (24 Files)

- **Brand (6):** `app/icon.svg`, `/images/brand/twiggy-wordmark.svg`, `/images/brand/twiggy-favicon.svg`, `/images/brand/genie-avatar.svg`, `/images/brand/ai-assistant-icon.svg`, `/images/brand/brand-illustration.svg`
- **Homepage & Promo (2):** `/images/hero/hero-pattern.svg`, `/images/illustrations/promo-genie.svg`
- **Cuisine Illustrations (8):** `/images/illustrations/cuisines/{south-indian,north-indian,chinese,street-food,healthy,seafood,biryani,desserts}.svg`
- **Cart, Search, Order & Error States (8):** `/images/states/{empty-cart,order-placed,no-results,order-success,delivery-progress,network-error,restaurant-unavailable,checkout-error}.svg`

---

## 2. All 3,000 Dish Records via `getDishImage()`

| Category | Manifest-Level Mapping (46 Base Dish Specs) | Live Disk Resolution (Current Files) |
| --- | ---: | ---: |
| **Exact matches (base / Regular / Special / Large)** | `2,391` | `0` *(individual dish `.jpg`s pending)* |
| **Representative combo matches** | `609` *(all disclosed)* | `0` *(falls back to cuisine photo with combo disclosure)* |
| **Cuisine fallbacks (verified on disk)** | `0` | **`3,000`** |
| **Default fallback** | `0` | `0` |
| **Missing without fallback** | `0` | **`0`** |

- **`normalizeDishName()`** strips only trailing `(Regular)`, `(Special)`, `(Large)`, or `(Combo)`, preserving semantic names like `Veg Thali (Coastal)`.
- **`sanitizeLocalImagePath()`** rejects `http://`, `https://`, `//`, `data:`, `javascript:`, and `..` traversal paths, blocking LLM-supplied or random external image URLs.

---

## 3. All 120 Restaurants via `getRestaurantImage()`

- **Restaurants tested:** `120 / 120`
- **Broken paths:** `0`
- **Wrong cuisine mappings:** `0`
- **Fake restaurant logos or interiors:** `0` (`public/images/restaurants/` intentionally contains zero files; every card discloses *"representative photo"* and `isActualRestaurantPhoto: false`)

---

## 4. Missing Individual Dish Photo Slots (46 Unpopulated Manifest Entries)

All 46 base dish filenames are mapped cleanly in `frontend/src/data/dish-image-map.json` and honestly marked `verified: false` with `null` attribution fields in `frontend/src/data/image-credits.json`. Until individual dish photos are added, all 3,000 dishes gracefully display their verified matching cuisine photograph (zero broken icons):

`aloo-paratha.jpg`, `bhel-puri.jpg`, `butter-chicken.jpg`, `chettinad-chicken.jpg`, `chicken-kathi-roll.jpg`, `chilli-paneer.jpg`, `chocolate-brownie.jpg`, `chole-bhature.jpg`, `crab-masala.jpg`, `dabeli.jpg`, `dal-makhani.jpg`, `egg-biryani.jpg`, `egg-fried-rice.jpg`, `fish-fry.jpg`, `fruit-custard.jpg`, `grilled-chicken-bowl.jpg`, `gulab-jamun.jpg`, `hyderabadi-chicken-biryani.jpg`, `idli-sambar.jpg`, `jeera-rice.jpg`, `kadai-paneer.jpg`, `kung-pao-chicken.jpg`, `lemon-rice.jpg`, `masala-dosa.jpg`, `medu-vada.jpg`, `millet-khichdi.jpg`, `mutton-biryani.jpg`, `mysore-masala-dosa.jpg`, `paneer-biryani.jpg`, `paneer-butter-masala.jpg`, `paneer-tikka-salad.jpg`, `pani-puri.jpg`, `pav-bhaji.jpg`, `peanut-chikki.jpg`, `prawn-curry.jpg`, `quinoa-salad.jpg`, `rasmalai.jpg`, `rava-upma.jpg`, `rogan-josh.jpg`, `schezwan-fried-rice.jpg`, `sprouts-chaat.jpg`, `vada-pav.jpg`, `veg-dum-biryani.jpg`, `veg-hakka-noodles.jpg`, `veg-manchurian.jpg`, `veg-thali-coastal.jpg`

---

## 5. Attribution & Licensing Status (`image-credits.json`)

- **Manifest entries:** `63` (`10` verified, `53` unverified)
- **Broken verified entries:** `0`
- **Fabricated credits on unverified entries:** `0` (all 53 missing entries keep `source: null`, `photographer: null`, `sourcePage: null`, `license: null`)
- **Missing attribution on verified entries:** `0`
- **Unlicensed or copyrighted third-party photos/logos:** `0` (all 10 raster images are locally generated editorial imagery; all 24 SVGs are original Twiggy Genie project assets)

---

## 6. 12-Point Audit Checklist

1. **No broken image paths:** PASS (`0` broken code refs, `0` broken verified manifest refs)
2. **No missing food images without fallback:** PASS (`0 / 3,000`)
3. **No wrong cuisine mappings:** PASS (`0` across 3,000 dishes & 120 restaurants)
4. **No incorrect dish name mappings:** PASS (`46/46` unique normalized base names mapped accurately)
5. **No images suggesting unsupported ingredients:** PASS (all dish/restaurant fallbacks carry explicit representative disclosures; combo variants disclose *"does not depict the full combo"*)
6. **No image implying allergen safety:** PASS (`0` safety/allergen-free claims in alt/disclosure strings; UI shows explicit dataset-only notice)
7. **No fake restaurant logos:** PASS (`0` files in `public/images/restaurants/`; `isActualRestaurantPhoto: false`)
8. **No copyrighted or unlicensed photos:** PASS (`0` external photos or third-party logos)
9. **Alt text is present:** PASS (`0` missing `alt` attributes across real JSX `<img>`/`<Image>` tags and all 3,000 `getDishImage()` results)
10. **Image credits are preserved:** PASS (`DishImage` & `FoodCard` render verified attribution; `image-credits.json` tracks all required fields)
11. **Mobile image layouts work:** PASS (verified live across `360px`, `390px`, `430px`, `768px`, `1024px`, and `1440px` with exact `4:3` ratios and `0` horizontal overflow)
12. **Next.js build succeeds:** PASS (`next build` exit `0`, 16 routes including `/icon.svg`)

---

## 7. Verification Evidence

Commands executed in `C:\Users\rohit\.gemini\antigravity\scratch\Twiggy\frontend`:

- `node --experimental-strip-types scripts/full_image_ui_audit.mjs` → **exit `0`** (all counts above)
- `npm run lint` (`tsc --noEmit`) → **exit `0`**
- `npm run typecheck` (`tsc --noEmit`) → **exit `0`**
- `npm test` (`node --experimental-strip-types --test tests/*.test.mjs`) → **`17/17 passed, 0 failed`** (`182.9 ms`)
- `npm run build` (`next build`) → **exit `0`** (16 routes compiled cleanly)
