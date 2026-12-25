import rawManifest from "../data/dish-image-map.json" with { type: "json" };
import { sanitizeLocalImagePath } from "./getDishImage.ts";

export interface ResolvedRestaurantImage {
  src: string;
  alt: string;
  cuisine: string;
  imageType: "cuisine_fallback" | "default_fallback";
  isActualRestaurantPhoto: false;
  disclosure: string;
  verified: boolean;
  status: "verified" | "missing";
  fallbackChain: string[];
}

interface CuisineEntry {
  cuisine: string;
  path: string;
  alt: string;
  verified: boolean;
  status: "verified" | "missing";
}

interface ManifestSubset {
  defaultFallback: {
    path: string;
    alt: string;
    verified: boolean;
    status: "verified" | "missing";
  };
  cuisines: Record<string, CuisineEntry>;
}

const manifest = rawManifest as ManifestSubset;

/**
 * Additional verified local cuisine-photo variants so adjacent restaurant cards
 * sharing the same cuisine don't repeat the exact same photograph.
 * Policy: NEVER invents restaurant logos or fictional storefronts/interiors.
 */
const CUISINE_RESTAURANT_VARIANTS: Record<string, readonly string[]> = {
  "South Indian": ["/images/cuisines/south-indian.jpg", "/images/restaurants/south-indian-2.jpg"],
  "North Indian": ["/images/cuisines/north-indian.jpg", "/images/restaurants/north-indian-2.jpg"],
  Chinese: ["/images/cuisines/chinese.jpg", "/images/restaurants/chinese-2.jpg"],
  "Street Food": ["/images/cuisines/street-food.jpg", "/images/restaurants/street-food-2.jpg"],
  Healthy: ["/images/cuisines/healthy.jpg", "/images/restaurants/healthy-2.jpg"],
  Seafood: ["/images/cuisines/seafood.jpg", "/images/restaurants/seafood-2.jpg"],
  Biryani: ["/images/cuisines/biryani.jpg", "/images/restaurants/biryani-2.jpg"],
  Desserts: ["/images/cuisines/desserts.jpg", "/images/restaurants/desserts-2.jpg"],
};

function stableVariantIndex(seed: string, length: number): number {
  if (length <= 1) return 0;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

/**
 * Resolve a representative local image for a restaurant using strictly its cuisine fallback
 * (deterministically rotating across verified editorial photos for the same cuisine).
 *
 * Policy: Twiggy Genie NEVER invents restaurant logos or fictional restaurant interiors.
 * Every returned image explicitly sets `isActualRestaurantPhoto: false` with a clear disclosure.
 */
export function getRestaurantImage(input: {
  restaurantId?: string;
  name?: string;
  cuisine: string;
  availableFiles?: ReadonlySet<string>;
  /** Strictly ignored: untrusted/LLM URLs are never accepted. */
  llmImageUrl?: never;
}): ResolvedRestaurantImage {
  const cuisineKey = input.cuisine.trim();
  const cuisineEntry = manifest.cuisines[cuisineKey];
  const defaultSafe =
    sanitizeLocalImagePath(manifest.defaultFallback.path) ?? "/images/dishes/default-food.jpg";

  const rawVariants = CUISINE_RESTAURANT_VARIANTS[cuisineKey] ?? [];
  const safeVariants = rawVariants
    .map((p) => sanitizeLocalImagePath(p))
    .filter((p): p is string => Boolean(p));

  const fallbackChain: string[] = [];
  const primaryCuisineSafe = sanitizeLocalImagePath(cuisineEntry?.path);
  if (safeVariants.length > 0) {
    const seed = input.restaurantId?.trim() || input.name?.trim() || cuisineKey;
    const startIdx = stableVariantIndex(seed, safeVariants.length);
    for (let i = 0; i < safeVariants.length; i++) {
      const candidate = safeVariants[(startIdx + i) % safeVariants.length];
      if (!fallbackChain.includes(candidate)) fallbackChain.push(candidate);
    }
  } else if (primaryCuisineSafe) {
    fallbackChain.push(primaryCuisineSafe);
  }
  if (primaryCuisineSafe && !fallbackChain.includes(primaryCuisineSafe)) {
    fallbackChain.push(primaryCuisineSafe);
  }
  if (!fallbackChain.includes(defaultSafe)) fallbackChain.push(defaultSafe);

  const isAvailable = (p: string, verifiedFlag: boolean) =>
    input.availableFiles ? input.availableFiles.has(p) : verifiedFlag;

  if (cuisineEntry && fallbackChain.length > 0) {
    for (const candidate of fallbackChain) {
      if (candidate === defaultSafe) continue;
      const hasFile = isAvailable(candidate, cuisineEntry.verified);
      if (hasFile || !input.availableFiles) {
        return {
          src: candidate,
          alt: cuisineEntry.alt,
          cuisine: cuisineEntry.cuisine,
          imageType: "cuisine_fallback",
          isActualRestaurantPhoto: false,
          disclosure:
            "Representative cuisine photograph — not the actual restaurant logo or interior.",
          verified: hasFile && cuisineEntry.verified,
          status: hasFile ? "verified" : "missing",
          fallbackChain,
        };
      }
    }
  }

  const hasDefault = isAvailable(defaultSafe, manifest.defaultFallback.verified);
  return {
    src: defaultSafe,
    alt: manifest.defaultFallback.alt,
    cuisine: cuisineKey,
    imageType: "default_fallback",
    isActualRestaurantPhoto: false,
    disclosure:
      "Representative default food photograph — not the actual restaurant logo or interior.",
    verified: hasDefault && manifest.defaultFallback.verified,
    status: hasDefault ? "verified" : "missing",
    fallbackChain,
  };
}
