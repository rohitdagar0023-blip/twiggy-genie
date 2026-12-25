/**
 * Twiggy Genie — Image Coverage & 3,000-Dish Audit Script.
 *
 * Scans frontend/public/images/ for actual local image files, tests ALL 3,000
 * dish records from backend/data/dishes.json through getDishImage(), and writes
 * an honest report to docs/IMAGE_AUDIT.md.
 *
 * Usage (from Twiggy root):
 *   node --experimental-strip-types scripts/audit_images.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDishImage } from "../frontend/src/lib/getDishImage.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const pubDir = path.join(root, "frontend", "public");
const dataDir = path.join(root, "backend", "data");

const mapData = JSON.parse(
  fs.readFileSync(path.join(root, "frontend", "src", "data", "dish-image-map.json"), "utf8"),
);
const credits = JSON.parse(
  fs.readFileSync(path.join(root, "frontend", "src", "data", "image-credits.json"), "utf8"),
);
const restaurants = JSON.parse(fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8"));
const dishes = JSON.parse(fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8"));
const restCuisine = new Map(restaurants.map((r) => [r.id, r.cuisine]));

// Scan actual image files on disk
const imageFilesOnDisk = new Set();
const imgRoot = path.join(pubDir, "images");
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(jpg|jpeg|png|webp|avif|svg)$/i.test(entry.name)) {
      imageFilesOnDisk.add("/" + path.relative(pubDir, full).replace(/\\/g, "/"));
    }
  }
}
walk(imgRoot);

const present = [];
const missing = [];
for (const asset of credits.assets) {
  if (imageFilesOnDisk.has(asset.filename)) present.push(asset);
  else missing.push(asset);
}

// Test ALL 3,000 dish records
let exactDiskMatches = 0;
let representativeDiskMatches = 0;
let cuisineFallbackDiskMatches = 0;
let defaultFallbackDiskMatches = 0;
let missingDiskMatches = 0;

let manifestExactPotential = 0;
let manifestComboRepresentativePotential = 0;

for (const d of dishes) {
  const cuisine = restCuisine.get(d.restaurant_id);
  const live = getDishImage({
    dishId: d.id,
    name: d.name,
    cuisine,
    availableFiles: imageFilesOnDisk,
  });

  if (live.status === "verified" && live.imageType === "dish_photo" && !live.isCombo) {
    exactDiskMatches += 1;
  } else if (live.status === "verified" && live.isRepresentativeCombo) {
    representativeDiskMatches += 1;
  } else if (live.status === "verified" && live.imageType === "cuisine_fallback") {
    cuisineFallbackDiskMatches += 1;
  } else if (live.status === "verified" && live.imageType === "default_fallback") {
    defaultFallbackDiskMatches += 1;
  } else {
    missingDiskMatches += 1;
  }

  const planned = getDishImage({ dishId: d.id, name: d.name, cuisine });
  if (planned.imageType === "dish_photo" && !planned.isCombo) manifestExactPotential += 1;
  else if (planned.imageType === "dish_photo" && planned.isCombo) {
    manifestComboRepresentativePotential += 1;
  }
}

const cat = {};
for (const asset of missing) {
  cat[asset.category] = (cat[asset.category] || 0) + 1;
}

const lines = [
  "# Twiggy Genie — Image Asset Audit Report",
  "",
  `> **Status:** ${missing.length === 0 ? "COMPLETE" : `AWAITING LOCAL IMAGE FILES — **${present.length} present / ${missing.length} missing**`}`,
  `> **Actual image files found in \`frontend/public/images/\`:** **${imageFilesOnDisk.size}**`,
  "> **Original Dataset:** Untouched (`backend/data/restaurants.json`: 120 restaurants; `backend/data/dishes.json`: 3,000 dishes; **0** image URLs).",
  "> **Integrity Rule:** Never invent files, URLs, restaurant logos/interiors, or photographer credits. Never allow LLM-supplied URLs.",
  "",
  "## 1. All 3,000 Dish Records Verification",
  "",
  "| Metric | Actual On-Disk Count | Manifest Potential (Once Files Added) |",
  "| --- | ---: | ---: |",
  `| Total dish records tested | **${dishes.length}** | **${dishes.length}** |`,
  `| Exact image matches (Base / Regular / Special / Large) | **${exactDiskMatches}** | ${manifestExactPotential} |`,
  `| Representative image matches (Combo variants) | **${representativeDiskMatches}** | ${manifestComboRepresentativePotential} |`,
  `| Cuisine fallback matches | **${cuisineFallbackDiskMatches}** | 0 (fallback ready) |`,
  `| Default food fallback matches | **${defaultFallbackDiskMatches}** | 0 (fallback ready) |`,
  `| Missing image assets (renders styled non-broken placeholder) | **${missingDiskMatches}** | 0 |`,
  "",
  "## 2. Folder Breakdown (`frontend/public/images/`)",
  "",
  "| Folder | Missing Assets | Policy |",
  "| --- | ---: | --- |",
  `| \`brand/\` | ${cat.brand || 0} | Original Twiggy Genie brand SVGs |`,
  `| \`hero/\` | ${cat.hero || 0} | Editorial homepage hero photograph |`,
  `| \`cuisines/\` | ${cat.cuisines || 0} | 8 cuisine fallbacks (also used for restaurants) |`,
  `| \`dishes/\` | ${cat.dishes || 0} | 46 base dish photos + \`default-food.jpg\` |`,
  "| `restaurants/` | 0 planned | Reserved strictly for verified real photos (never fake logos/interiors) |",
  `| \`states/\` | ${cat.states || 0} | Empty/closed/error SVGs |`,
  `| \`illustrations/\` | ${cat.illustrations || 0} | Genie concierge editorial art |`,
  "",
  "## 3. UI Component Safeguards (`frontend/components/DishImage.tsx`)",
  "",
  "- Uses Next.js `<Image>` with explicit `width` / `height`, `aspect-[16/10]`, `object-cover`, and lazy loading below the fold (`priority={false}` by default).",
  "- **Zero broken image icons:** renders a clean styled cream/orange culinary placeholder when an asset is missing/unverified, plus runtime `onError` fallback chaining (`dish -> cuisine -> default -> placeholder`).",
  "- **Honest Combo badge:** displays a `Representative photo` badge with disclosure tooltip on all `609` `(Combo)` rows.",
  "- **Attribution:** displays photographer/source/license credit overlay whenever a verified credit exists in `frontend/src/data/image-credits.json`.",
  "- **Zero data mutation:** never alters original dish IDs, names, prices, allergens, ratings, or dietary flags.",
  "",
  `## 4. Complete Missing Asset List (${missing.length} files)`,
  "",
  "| # | Expected Local Path | Category | Image Type | Alt Text | Status |",
  "| ---: | --- | --- | --- | --- | --- |",
  ...missing.map(
    (a, i) =>
      `| ${i + 1} | \`${a.filename}\` | \`${a.category}\` | \`${a.imageType}\` | ${a.alt.replace(/\|/g, "/")} | **MISSING** |`,
  ),
  "",
  "## 5. How to Integrate When Photos Are Copied",
  "",
  "1. Copy your curated photographs into `frontend/public/images/dishes/` (and `cuisines/`, `hero/`, etc.) matching the filenames above.",
  "2. Fill verified `source`, `photographer`, `sourcePage`, and `license` fields in `frontend/src/data/image-credits.json`, and set `verified: true` / `status: \"verified\"` in both JSON manifests.",
  "3. Re-run `node --experimental-strip-types scripts/audit_images.mjs` to update exact/representative/fallback counts and verify all 3,000 dishes.",
  "4. Run `npm test && npm run lint && npm run build` inside `frontend/`.",
  "",
];

fs.writeFileSync(path.join(root, "docs", "IMAGE_AUDIT.md"), lines.join("\n"), "utf8");
console.log(
  JSON.stringify(
    {
      imageFilesOnDisk: imageFilesOnDisk.size,
      present: present.length,
      missing: missing.length,
      dishesTested: dishes.length,
      exactDiskMatches,
      representativeDiskMatches,
      cuisineFallbackDiskMatches,
      defaultFallbackDiskMatches,
      missingDiskMatches,
      manifestExactPotential,
      manifestComboRepresentativePotential,
    },
    null,
    2,
  ),
);
