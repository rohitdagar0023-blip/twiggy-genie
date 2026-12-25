import rawManifest from "../data/dish-image-map.json" with { type: "json" };

export type DishVariant = "base" | "regular" | "special" | "large" | "combo";

export type DishImageType =
  | "override_exact"
  | "dish_photo"
  | "cuisine_fallback"
  | "default_fallback";

export interface NormalizedDishName {
  rawName: string;
  baseName: string;
  variant: DishVariant;
  isCombo: boolean;
}

export interface ResolvedDishImage {
  src: string;
  alt: string;
  baseName: string;
  variant: DishVariant;
  isCombo: boolean;
  isRepresentativeCombo: boolean;
  disclosure: string | null;
  imageType: DishImageType;
  verified: boolean;
  status: "verified" | "missing";
  fallbackChain: string[];
}

interface DishEntry {
  baseName: string;
  slug: string;
  cuisine: string;
  path: string;
  cuisineFallbackPath: string;
  alt: string;
  comboAlt: string;
  comboDisclosure: string;
  imageType: "dish_photo";
  verified: boolean;
  status: "verified" | "missing";
}

interface CuisineEntry {
  cuisine: string;
  slug: string;
  path: string;
  alt: string;
  imageType: "cuisine_fallback";
  verified: boolean;
  status: "verified" | "missing";
}

interface OverrideEntry {
  path: string;
  alt?: string;
  verified?: boolean;
}

interface DishImageManifest {
  defaultFallback: {
    path: string;
    alt: string;
    verified: boolean;
    status: "verified" | "missing";
  };
  overrides: Record<string, OverrideEntry>;
  cuisines: Record<string, CuisineEntry>;
  dishes: Record<string, DishEntry>;
}

const manifest = rawManifest as DishImageManifest;

// Strips ONLY trailing (Regular), (Special), (Large), or (Combo).
// Preserves semantic dish names such as "Veg Thali (Coastal)".
const VARIANT_SUFFIX_RE = /\s*\((Regular|Special|Large|Combo)\)\s*$/i;

/**
 * Normalize a dataset dish name to its canonical base name and variant tag.
 */
export function normalizeDishName(rawName: string): NormalizedDishName {
  const cleaned = rawName.trim();
  const match = cleaned.match(VARIANT_SUFFIX_RE);
  if (!match) {
    return {
      rawName: cleaned,
      baseName: cleaned,
      variant: "base",
      isCombo: false,
    };
  }
  const variant = match[1].toLowerCase() as DishVariant;
  const baseName = cleaned.replace(VARIANT_SUFFIX_RE, "").trim();
  return {
    rawName: cleaned,
    baseName,
    variant,
    isCombo: variant === "combo",
  };
}

/**
 * Strict local-path guard ensuring ONLY relative `/images/...` assets are allowed.
 * Rejects external URLs (http/https), protocol-relative URLs (//), data/javascript URIs,
 * and path traversal (`..`). Prevents LLM-supplied or random image URLs.
 */
export function sanitizeLocalImagePath(candidate: string | null | undefined): string | null {
  if (!candidate || typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/images/")) return null;
  if (trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("\0")) return null;
  if (/^[a-z]+:/i.test(trimmed) || trimmed.startsWith("//")) return null;
  if (!/^\/images\/[a-z0-9/_\-.]+$/i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Resolve the curated local image for any Twiggy dish:
 *   1. Exact verified dish-ID override (if present & available)
 *   2. Normalized base dish photograph (Regular/Special/Large/Combo)
 *   3. Cuisine-specific fallback
 *   4. Default food fallback
 *
 * Combo variants ALWAYS carry `isRepresentativeCombo: true` and honest disclosure text
 * rather than falsely claiming an exact photo of the complete combination.
 */
export function getDishImage(input: {
  dishId?: string | null;
  name: string;
  cuisine?: string | null;
  /** Optional allowlist of verified local paths present on disk. */
  availableFiles?: ReadonlySet<string>;
  /** Strictly ignored: untrusted/LLM URLs are never accepted. */
  llmImageUrl?: never;
}): ResolvedDishImage {
  const norm = normalizeDishName(input.name);
  const dishEntry = manifest.dishes[norm.baseName];
  const resolvedCuisine = input.cuisine?.trim() || dishEntry?.cuisine || "";
  const cuisineEntry = resolvedCuisine ? manifest.cuisines[resolvedCuisine] : undefined;
  const defaultPath = manifest.defaultFallback.path;

  const isAvailable = (p: string | null, verifiedFlag: boolean): boolean => {
    if (!p) return false;
    if (input.availableFiles) return input.availableFiles.has(p);
    return verifiedFlag;
  };

  const fallbackChain: string[] = [];
  const pushUnique = (p: string | null | undefined) => {
    const safe = sanitizeLocalImagePath(p);
    if (safe && !fallbackChain.includes(safe)) fallbackChain.push(safe);
  };

  // 1. Exact dish-ID override (verified only)
  const override = input.dishId ? manifest.overrides[input.dishId.trim()] : undefined;
  const overrideSafe = sanitizeLocalImagePath(override?.path);
  pushUnique(overrideSafe);
  pushUnique(dishEntry?.path);
  pushUnique(cuisineEntry?.path);
  pushUnique(defaultPath);

  if (override && overrideSafe && isAvailable(overrideSafe, Boolean(override.verified))) {
    return {
      src: overrideSafe,
      alt: norm.isCombo
        ? `Representative photograph of ${norm.baseName} — does not show all combo accompaniments`
        : override.alt ?? `${norm.baseName}`,
      baseName: norm.baseName,
      variant: norm.variant,
      isCombo: norm.isCombo,
      isRepresentativeCombo: norm.isCombo,
      disclosure: norm.isCombo
        ? "Representative photo of the main dish; actual combo items may vary."
        : null,
      imageType: "override_exact",
      verified: true,
      status: "verified",
      fallbackChain,
    };
  }

  // 2. Normalized base dish photograph
  if (dishEntry) {
    const dishSafe = sanitizeLocalImagePath(dishEntry.path);
    const hasFile = isAvailable(dishSafe, dishEntry.verified);
    if (dishSafe && (hasFile || !input.availableFiles)) {
      return {
        src: dishSafe,
        alt: norm.isCombo ? dishEntry.comboAlt : dishEntry.alt,
        baseName: norm.baseName,
        variant: norm.variant,
        isCombo: norm.isCombo,
        isRepresentativeCombo: norm.isCombo,
        disclosure: norm.isCombo ? dishEntry.comboDisclosure : null,
        imageType: "dish_photo",
        verified: hasFile && dishEntry.verified,
        status: hasFile ? "verified" : "missing",
        fallbackChain,
      };
    }
  }

  // 3. Cuisine-specific fallback
  if (cuisineEntry) {
    const cuisineSafe = sanitizeLocalImagePath(cuisineEntry.path);
    const hasFile = isAvailable(cuisineSafe, cuisineEntry.verified);
    if (cuisineSafe && (hasFile || !input.availableFiles)) {
      return {
        src: cuisineSafe,
        alt: norm.isCombo
          ? `Representative ${cuisineEntry.cuisine} photograph for ${norm.baseName} combo`
          : cuisineEntry.alt,
        baseName: norm.baseName,
        variant: norm.variant,
        isCombo: norm.isCombo,
        isRepresentativeCombo: norm.isCombo,
        disclosure: norm.isCombo
          ? "Representative cuisine photograph; does not depict the full combo."
          : "Representative cuisine photograph.",
        imageType: "cuisine_fallback",
        verified: hasFile && cuisineEntry.verified,
        status: hasFile ? "verified" : "missing",
        fallbackChain,
      };
    }
  }

  // 4. Default food fallback
  const safeDefault = sanitizeLocalImagePath(defaultPath) ?? "/images/dishes/default-food.jpg";
  const hasDefault = isAvailable(safeDefault, manifest.defaultFallback.verified);
  return {
    src: safeDefault,
    alt: norm.isCombo
      ? `Representative food photograph for ${norm.baseName} combo`
      : manifest.defaultFallback.alt,
    baseName: norm.baseName,
    variant: norm.variant,
    isCombo: norm.isCombo,
    isRepresentativeCombo: norm.isCombo,
    disclosure: norm.isCombo
      ? "Representative default food photograph; does not depict the full combo."
      : "Representative default food photograph.",
    imageType: "default_fallback",
    verified: hasDefault && manifest.defaultFallback.verified,
    status: hasDefault ? "verified" : "missing",
    fallbackChain,
  };
}
