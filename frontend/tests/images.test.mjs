import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import dishImageMap from "../src/data/dish-image-map.json" with { type: "json" };
import imageCredits from "../src/data/image-credits.json" with { type: "json" };
import {
  getDishImage,
  normalizeDishName,
  sanitizeLocalImagePath,
} from "../src/lib/getDishImage.ts";
import { getRestaurantImage } from "../src/lib/getRestaurantImage.ts";

test("manifest covers all 8 cuisines and all 46 unique base dish names from original dataset", async () => {
  const dataDir = path.resolve(process.cwd(), "..", "backend", "data");
  const restaurants = JSON.parse(await fs.readFile(path.join(dataDir, "restaurants.json"), "utf8"));
  const dishes = JSON.parse(await fs.readFile(path.join(dataDir, "dishes.json"), "utf8"));

  assert.equal(restaurants.length, 120);
  assert.equal(dishes.length, 3000);

  const cuisines = new Set(restaurants.map((r) => r.cuisine));
  assert.equal(cuisines.size, 8);
  for (const c of cuisines) {
    assert.ok(dishImageMap.cuisines[c], `Missing cuisine in manifest: ${c}`);
  }

  const baseNames = new Set(dishes.map((d) => normalizeDishName(d.name).baseName));
  assert.equal(baseNames.size, 46);
  for (const base of baseNames) {
    assert.ok(dishImageMap.dishes[base], `Missing base dish in manifest: ${base}`);
  }
});

test("normalizeDishName handles Regular/Special/Large/Combo and preserves Coastal suffix", () => {
  assert.deepEqual(normalizeDishName("Masala Dosa (Regular)"), {
    rawName: "Masala Dosa (Regular)",
    baseName: "Masala Dosa",
    variant: "regular",
    isCombo: false,
  });
  assert.deepEqual(normalizeDishName("Masala Dosa (Special)"), {
    rawName: "Masala Dosa (Special)",
    baseName: "Masala Dosa",
    variant: "special",
    isCombo: false,
  });
  assert.deepEqual(normalizeDishName("Masala Dosa (Large)"), {
    rawName: "Masala Dosa (Large)",
    baseName: "Masala Dosa",
    variant: "large",
    isCombo: false,
  });
  assert.deepEqual(normalizeDishName("Masala Dosa (Combo)"), {
    rawName: "Masala Dosa (Combo)",
    baseName: "Masala Dosa",
    variant: "combo",
    isCombo: true,
  });
  assert.deepEqual(normalizeDishName("Veg Thali (Coastal)"), {
    rawName: "Veg Thali (Coastal)",
    baseName: "Veg Thali (Coastal)",
    variant: "base",
    isCombo: false,
  });
  assert.deepEqual(normalizeDishName("Veg Thali (Coastal) (Combo)"), {
    rawName: "Veg Thali (Coastal) (Combo)",
    baseName: "Veg Thali (Coastal)",
    variant: "combo",
    isCombo: true,
  });
});

test("getDishImage enforces combo disclosure and fallback chain", () => {
  const comboImg = getDishImage({
    dishId: "D0011",
    name: "Idli Sambar (Combo)",
    cuisine: "South Indian",
  });
  assert.equal(comboImg.src, "/images/dishes/idli-sambar.jpg");
  assert.equal(comboImg.isCombo, true);
  assert.equal(comboImg.isRepresentativeCombo, true);
  assert.match(comboImg.disclosure ?? "", /Representative photo/i);
  assert.match(comboImg.alt, /does not show all combo/i);

  // When dish file missing locally, falls back to cuisine, then default food fallback
  const cuisineFallback = getDishImage({
    name: "Masala Dosa",
    cuisine: "South Indian",
    availableFiles: new Set(["/images/cuisines/south-indian.jpg"]),
  });
  assert.equal(cuisineFallback.src, "/images/cuisines/south-indian.jpg");
  assert.equal(cuisineFallback.imageType, "cuisine_fallback");

  const defaultFallback = getDishImage({
    name: "Unknown Mystery Dish",
    cuisine: "Unknown",
    availableFiles: new Set(["/images/dishes/default-food.jpg"]),
  });
  assert.equal(defaultFallback.src, "/images/dishes/default-food.jpg");
  assert.equal(defaultFallback.imageType, "default_fallback");
});

test("getRestaurantImage never invents logos or interiors and rotates distinct cuisine variants", () => {
  const r = getRestaurantImage({
    restaurantId: "R001",
    name: "Chaat Hub 1",
    cuisine: "South Indian",
    availableFiles: new Set(["/images/cuisines/south-indian.jpg"]),
  });
  assert.equal(r.src, "/images/cuisines/south-indian.jpg");
  assert.equal(r.imageType, "cuisine_fallback");
  assert.equal(r.isActualRestaurantPhoto, false);
  assert.match(r.disclosure, /not the actual restaurant logo or interior/i);

  const seen = new Set();
  for (const id of ["R001", "R002", "R003", "R004", "R005", "R006"]) {
    const img = getRestaurantImage({ restaurantId: id, cuisine: "South Indian" });
    assert.equal(img.isActualRestaurantPhoto, false);
    seen.add(img.src);
  }
  assert.equal(seen.size, 2, "Expected both verified South Indian editorial variants to be used");
});

test("sanitizeLocalImagePath blocks external, protocol-relative, data, and traversal URLs", () => {
  assert.equal(sanitizeLocalImagePath("/images/dishes/masala-dosa.jpg"), "/images/dishes/masala-dosa.jpg");
  assert.equal(sanitizeLocalImagePath("https://evil.example/photo.jpg"), null);
  assert.equal(sanitizeLocalImagePath("http://cdn.example/photo.jpg"), null);
  assert.equal(sanitizeLocalImagePath("//evil.example/photo.jpg"), null);
  assert.equal(sanitizeLocalImagePath("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(sanitizeLocalImagePath("javascript:alert(1)"), null);
  assert.equal(sanitizeLocalImagePath("/images/../../etc/passwd"), null);
  assert.equal(sanitizeLocalImagePath("images/dishes/dosa.jpg"), null);
});

test("image-credits manifest tracks required fields honestly with zero fake credits", () => {
  assert.ok(imageCredits.assets.length === 71);
  for (const asset of imageCredits.assets) {
    assert.ok("filename" in asset);
    assert.ok("alt" in asset);
    assert.ok("source" in asset);
    assert.ok("photographer" in asset);
    assert.ok("sourcePage" in asset);
    assert.ok("license" in asset);
    assert.ok("imageType" in asset);
    if (!asset.verified) {
      assert.equal(asset.source, null);
      assert.equal(asset.photographer, null);
      assert.equal(asset.sourcePage, null);
      assert.equal(asset.license, null);
    }
  }
});

test("all non-food brand, hero, cuisine, and state SVG assets exist locally with zero external URLs", async () => {
  const requiredSvgs = [
    "app/icon.svg",
    "public/images/brand/twiggy-wordmark.svg",
    "public/images/brand/twiggy-favicon.svg",
    "public/images/brand/genie-avatar.svg",
    "public/images/brand/ai-assistant-icon.svg",
    "public/images/brand/brand-illustration.svg",
    "public/images/hero/hero-pattern.svg",
    "public/images/illustrations/promo-genie.svg",
    "public/images/illustrations/cuisines/south-indian.svg",
    "public/images/illustrations/cuisines/north-indian.svg",
    "public/images/illustrations/cuisines/chinese.svg",
    "public/images/illustrations/cuisines/street-food.svg",
    "public/images/illustrations/cuisines/healthy.svg",
    "public/images/illustrations/cuisines/seafood.svg",
    "public/images/illustrations/cuisines/biryani.svg",
    "public/images/illustrations/cuisines/desserts.svg",
    "public/images/states/empty-cart.svg",
    "public/images/states/order-placed.svg",
    "public/images/states/no-results.svg",
    "public/images/states/order-success.svg",
    "public/images/states/delivery-progress.svg",
    "public/images/states/network-error.svg",
    "public/images/states/restaurant-unavailable.svg",
    "public/images/states/checkout-error.svg",
  ];

  for (const relPath of requiredSvgs) {
    const full = path.resolve(process.cwd(), relPath);
    const svg = await fs.readFile(full, "utf8");
    assert.match(svg, /<svg\b[^>]*>/i, `Missing <svg> root in ${relPath}`);
    assert.match(svg, /<\/svg>/i, `Missing </svg> closing tag in ${relPath}`);
    assert.doesNotMatch(svg, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/i, `External URL disallowed in ${relPath}`);
  }
});
