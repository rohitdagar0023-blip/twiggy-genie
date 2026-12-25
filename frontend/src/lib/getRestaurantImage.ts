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
 * Resolve a representative local image for a restaurant using strictly its cuisine fallback.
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

  const fallbackChain: string[] = [];
  const cuisineSafe = sanitizeLocalImagePath(cuisineEntry?.path);
  if (cuisineSafe) fallbackChain.push(cuisineSafe);
  if (!fallbackChain.includes(defaultSafe)) fallbackChain.push(defaultSafe);

  const isAvailable = (p: string, verifiedFlag: boolean) =>
    input.availableFiles ? input.availableFiles.has(p) : verifiedFlag;

  if (cuisineEntry && cuisineSafe) {
    const hasFile = isAvailable(cuisineSafe, cuisineEntry.verified);
    if (hasFile || !input.availableFiles) {
      return {
        src: cuisineSafe,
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
