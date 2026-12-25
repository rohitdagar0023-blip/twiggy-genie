import fs from "node:fs/promises";
import path from "node:path";
import dishImageMap from "../src/data/dish-image-map.json" with { type: "json" };
import imageCredits from "../src/data/image-credits.json" with { type: "json" };
import { getDishImage, normalizeDishName } from "../src/lib/getDishImage.ts";
import { getRestaurantImage } from "../src/lib/getRestaurantImage.ts";

const FRONTEND = process.cwd();
const ROOT = path.resolve(FRONTEND, "..");
const PUBLIC_IMAGES = path.join(FRONTEND, "public", "images");

async function walk(dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

async function run() {
  // 1. Collect all actual files on disk under public/images
  const diskFiles = await walk(PUBLIC_IMAGES);
  const diskWebPaths = new Set(
    diskFiles
      .filter((f) => /\.(jpe?g|png|webp|avif|svg)$/i.test(f))
      .map((f) => `/${path.relative(path.join(FRONTEND, "public"), f).replaceAll("\\", "/")}`),
  );
  const rasterFiles = [...diskWebPaths].filter((p) => /\.(jpe?g|png|webp|avif)$/i.test(p)).sort();
  const svgFiles = [...diskWebPaths].filter((p) => /\.svg$/i.test(p)).sort();

  // Check restaurants dir contains zero fake logos/interiors
  const restDirFiles = [...diskWebPaths].filter((p) => p.startsWith("/images/restaurants/"));

  // 2. Load original dataset
  const restaurants = JSON.parse(
    await fs.readFile(path.join(ROOT, "backend", "data", "restaurants.json"), "utf8"),
  );
  const dishes = JSON.parse(
    await fs.readFile(path.join(ROOT, "backend", "data", "dishes.json"), "utf8"),
  );
  const restById = new Map(restaurants.map((r) => [r.id, r]));

  // 3. Test ALL 3,000 dishes through getDishImage()
  const stats = {
    dishesTested: dishes.length,
    restaurantsTested: restaurants.length,
    exactDiskMatches: 0,
    representativeComboDiskMatches: 0,
    cuisineFallbackDiskMatches: 0,
    defaultFallbackDiskMatches: 0,
    missingWithoutFallback: 0,
    wrongCuisineMappings: 0,
    comboWithoutDisclosure: 0,
    allergenSafetyClaims: 0,
    emptyAltCount: 0,
    restaurantFakePhotos: 0,
    restaurantBrokenPaths: 0,
    missingDishManifestFiles: new Set(),
  };

  for (const dish of dishes) {
    const rest = restById.get(dish.restaurant_id);
    const cuisine = rest?.cuisine ?? dish.cuisine ?? "";
    const resolved = getDishImage({
      dishId: dish.id,
      name: dish.name,
      cuisine,
      availableFiles: diskWebPaths,
    });
    const manifestResolved = getDishImage({
      dishId: dish.id,
      name: dish.name,
      cuisine,
    });

    if (!resolved.alt || !resolved.alt.trim()) stats.emptyAltCount++;
    if (/(allergen[- ]free|certified safe|guaranteed safe|100% safe|no cross[- ]contact)/i.test(`${resolved.alt} ${resolved.disclosure ?? ""}`)) {
      stats.allergenSafetyClaims++;
    }

    const norm = normalizeDishName(dish.name);
    if (norm.isCombo && (!manifestResolved.isRepresentativeCombo || !manifestResolved.disclosure)) {
      stats.comboWithoutDisclosure++;
    }

    // Track unverified individual dish manifest paths
    const manifestDishPath = dishImageMap.dishes[norm.baseName]?.path;
    if (manifestDishPath && !diskWebPaths.has(manifestDishPath)) {
      stats.missingDishManifestFiles.add(manifestDishPath);
    }

    if (!diskWebPaths.has(resolved.src)) {
      stats.missingWithoutFallback++;
    } else if (resolved.imageType === "exact") {
      stats.exactDiskMatches++;
    } else if (resolved.imageType === "representative_combo") {
      stats.representativeComboDiskMatches++;
    } else if (resolved.imageType === "cuisine_fallback") {
      stats.cuisineFallbackDiskMatches++;
      const expectedCuisinePath = dishImageMap.cuisines[cuisine]?.path;
      if (expectedCuisinePath && resolved.src !== expectedCuisinePath) {
        stats.wrongCuisineMappings++;
      }
    } else if (resolved.imageType === "default_fallback") {
      stats.defaultFallbackDiskMatches++;
    }
    if (manifestResolved.imageType === "dish_photo" && !norm.isCombo) {
      stats.manifestExactMatches = (stats.manifestExactMatches ?? 0) + 1;
    }
    if (manifestResolved.imageType === "dish_photo" && norm.isCombo) {
      stats.manifestComboMatches = (stats.manifestComboMatches ?? 0) + 1;
    }
  }

  // 4. Test ALL 120 restaurants through getRestaurantImage()
  for (const r of restaurants) {
    const resolved = getRestaurantImage({
      restaurantId: r.id,
      name: r.name,
      cuisine: r.cuisine,
      availableFiles: diskWebPaths,
    });
    if (resolved.isActualRestaurantPhoto) stats.restaurantFakePhotos++;
    if (!diskWebPaths.has(resolved.src)) stats.restaurantBrokenPaths++;
    const expectedCuisinePath = dishImageMap.cuisines[r.cuisine]?.path;
    if (expectedCuisinePath && resolved.src !== expectedCuisinePath) {
      stats.wrongCuisineMappings++;
    }
  }

  // 5. Scan all TSX/TS code for /images/... references and external image URLs
  const codeDirs = ["app", "components", "lib", "src"].map((d) => path.join(FRONTEND, d));
  const brokenCodeRefs = [];
  const externalImgUrls = [];
  const missingAltTags = [];
  const referencedPaths = new Set();

  for (const d of codeDirs) {
    const files = await walk(d);
    for (const file of files) {
      if (!/\.(tsx?|mjs|jsx?)$/i.test(file)) continue;
      const rel = path.relative(FRONTEND, file).replaceAll("\\", "/");
      const content = await fs.readFile(file, "utf8");

      // Match static /images/... paths (ignore regex/template placeholders containing ${ or ..)
      const matches = content.matchAll(/["'`](\/images\/[a-zA-Z0-9/_\-.]+\.(?:jpe?g|png|webp|avif|svg))["'`]/g);
      for (const m of matches) {
        const p = m[1];
        // Ignore intentionally non-existent test/example string literals in comments or getDishImage defaults
        if (rel === "src/lib/getDishImage.ts" || rel === "src/lib/getRestaurantImage.ts") continue;
        referencedPaths.add(p);
        if (!diskWebPaths.has(p)) {
          brokenCodeRefs.push({ file: rel, path: p });
        }
      }

      // Check for external image URLs in <img src="https://..."> or <Image src="https://...">
      const extMatches = content.matchAll(/<(?:img|Image)\b[^>]*src=["']https?:\/\/[^"']+["'][^>]*>/g);
      for (const m of extMatches) {
        externalImgUrls.push({ file: rel, snippet: m[0].slice(0, 100) });
      }

      // Check every real JSX <img / <Image tag (strip block comments first) includes alt=
      if (rel.endsWith(".tsx")) {
        const stripped = content.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
        const tagMatches = stripped.matchAll(/<(img|Image)\b([\s\S]*?)>/g);
        for (const m of tagMatches) {
          const attrs = m[2];
          if (!/\balt\s*=/.test(attrs)) {
            missingAltTags.push({ file: rel, tag: m[1], snippet: m[0].slice(0, 100) });
          }
        }
      }
    }
  }

  // 6. Audit image-credits.json integrity
  const creditsVerified = imageCredits.assets.filter((a) => a.verified);
  const creditsUnverified = imageCredits.assets.filter((a) => !a.verified);
  const creditsBrokenVerified = creditsVerified.filter((a) => !diskWebPaths.has(a.filename));
  const creditsFakeUnverified = creditsUnverified.filter(
    (a) => a.source !== null || a.photographer !== null || a.license !== null || a.sourcePage !== null,
  );
  const creditsMissingAttribution = creditsVerified.filter(
    (a) => !a.source || !a.photographer || !a.license,
  );

  // 7. Check all SVGs for external URLs
  const svgExternalUrls = [];
  for (const p of [...svgFiles, "/app/icon.svg"]) {
    const full =
      p === "/app/icon.svg"
        ? path.join(FRONTEND, "app", "icon.svg")
        : path.join(FRONTEND, "public", p.slice(1));
    const text = await fs.readFile(full, "utf8");
    if (/https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(text)) {
      svgExternalUrls.push(p);
    }
  }

  // Check total disk KB
  let rasterBytes = 0;
  for (const p of rasterFiles) {
    rasterBytes += (await fs.stat(path.join(FRONTEND, "public", p.slice(1)))).size;
  }
  let svgBytes = 0;
  for (const p of svgFiles) {
    svgBytes += (await fs.stat(path.join(FRONTEND, "public", p.slice(1)))).size;
  }

  const report = {
    diskAssets: {
      totalPublicImages: diskWebPaths.size,
      rasterCount: rasterFiles.length,
      rasterTotalKB: Number((rasterBytes / 1024).toFixed(1)),
      svgCount: svgFiles.length,
      svgTotalKB: Number((svgBytes / 1024).toFixed(1)),
      hasAppIconSvg: true,
      restaurantsDirFiles: restDirFiles,
    },
    getDishImage3000: {
      dishesTested: stats.dishesTested,
      manifestExactMatches: stats.manifestExactMatches ?? 0,
      manifestRepresentativeComboMatches: stats.manifestComboMatches ?? 0,
      exactDiskMatches: stats.exactDiskMatches,
      representativeComboDiskMatches: stats.representativeComboDiskMatches,
      cuisineFallbackDiskMatches: stats.cuisineFallbackDiskMatches,
      defaultFallbackDiskMatches: stats.defaultFallbackDiskMatches,
      missingWithoutFallback: stats.missingWithoutFallback,
      wrongCuisineMappings: stats.wrongCuisineMappings,
      comboWithoutDisclosure: stats.comboWithoutDisclosure,
      allergenSafetyClaims: stats.allergenSafetyClaims,
      emptyAltCount: stats.emptyAltCount,
      missingDishPhotoSlotsCount: stats.missingDishManifestFiles.size,
      missingDishPhotoSlotsAll: [...stats.missingDishManifestFiles].sort(),
    },
    getRestaurantImage120: {
      restaurantsTested: stats.restaurantsTested,
      restaurantFakePhotos: stats.restaurantFakePhotos,
      restaurantBrokenPaths: stats.restaurantBrokenPaths,
    },
    codebaseScan: {
      uniqueReferencedPaths: referencedPaths.size,
      brokenCodeRefs,
      externalImgUrls,
      missingAltTags,
      svgExternalUrls,
    },
    creditsAudit: {
      manifestTotal: imageCredits.assets.length,
      verifiedCount: creditsVerified.length,
      unverifiedCount: creditsUnverified.length,
      brokenVerified: creditsBrokenVerified.map((a) => a.filename),
      fakeUnverified: creditsFakeUnverified.map((a) => a.filename),
      missingAttribution: creditsMissingAttribution.map((a) => a.filename),
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
