"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Flame,
  GitCompareArrows,
  Heart,
  Info,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Star,
  Timer,
} from "lucide-react";
import rawCredits from "@/src/data/image-credits.json";
import { getDishImage } from "@/src/lib/getDishImage";
import type { Dish } from "@/lib/types";
import { DishImage } from "./DishImage";

interface FoodCardProps {
  dish: Dish;
  onAdd?: (dishId: string) => Promise<void> | void;
  adding?: boolean;
  compact?: boolean;
  reasons?: string[];
  showInlineReason?: boolean;
  priorityImage?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (dishId: string, nextValue: boolean) => void;
  onCompare?: (dish: Dish, reasons?: string[]) => void;
  isComparing?: boolean;
  onAskFollowUp?: (dish: Dish) => void;
}

interface CreditEntry {
  filename: string;
  source: string | null;
  photographer: string | null;
  license: string | null;
  verified: boolean;
}

const creditsByPath = new Map<string, CreditEntry>(
  (rawCredits as { assets: CreditEntry[] }).assets.map((a) => [a.filename, a]),
);

const FAV_STORAGE_KEY = "twiggy_favorite_dishes";

const VEG_BADGE: Record<Dish["veg_type"], { label: string; dot: string; cls: string }> = {
  veg: {
    label: "VEG",
    dot: "bg-emerald-600",
    cls: "border-emerald-600/70 text-emerald-800 bg-emerald-50",
  },
  egg: {
    label: "EGG",
    dot: "bg-amber-600",
    cls: "border-amber-600/70 text-amber-800 bg-amber-50",
  },
  nonveg: {
    label: "NON-VEG",
    dot: "bg-red-600",
    cls: "border-red-600/70 text-red-800 bg-red-50",
  },
};

function readLocalFavorite(dishId: string): boolean {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return false;
    const ids = JSON.parse(raw) as string[];
    return Array.isArray(ids) && ids.includes(dishId);
  } catch {
    return false;
  }
}

function writeLocalFavorite(dishId: string, next: boolean): void {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    const current = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    if (next) current.add(dishId);
    else current.delete(dishId);
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...current]));
  } catch {
    // Ignore storage unavailability
  }
}

export function FoodCard({
  dish,
  onAdd,
  adding = false,
  compact = false,
  reasons,
  showInlineReason = false,
  priorityImage = false,
  isFavorite,
  onToggleFavorite,
  onCompare,
  isComparing = false,
  onAskFollowUp,
}: FoodCardProps) {
  const badge = VEG_BADGE[dish.veg_type];
  const [internalFav, setInternalFav] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showWhy, setShowWhy] = useState(false);

  useEffect(() => {
    if (isFavorite === undefined) {
      setInternalFav(readLocalFavorite(dish.id));
    }
  }, [dish.id, isFavorite]);

  const fav = isFavorite ?? internalFav;

  const toggleFav = () => {
    const next = !fav;
    if (isFavorite === undefined) {
      setInternalFav(next);
      writeLocalFavorite(dish.id, next);
    }
    onToggleFavorite?.(dish.id, next);
  };

  // Resolve image strictly through getDishImage() (never LLM URLs) for attribution & disclosure.
  const imgMeta = useMemo(
    () => getDishImage({ dishId: dish.id, name: dish.name, cuisine: dish.cuisine }),
    [dish.id, dish.name, dish.cuisine],
  );

  const resolvedCredit = useMemo(() => {
    for (const p of imgMeta.fallbackChain) {
      const c = creditsByPath.get(p);
      if (c?.verified) return c;
    }
    return undefined;
  }, [imgMeta.fallbackChain]);

  // Grounded "Why this recommendation" facts strictly derived from backend fields.
  const whyItems = useMemo(() => {
    if (reasons && reasons.length > 0) return reasons;
    const items: string[] = [];
    if (dish.veg_type === "veg" && dish.jain_friendly) items.push("Jain-friendly vegetarian");
    else items.push(`${badge.label} dish matching your profile`);
    if (dish.restaurant_rating != null) {
      items.push(`Restaurant rated ${dish.restaurant_rating.toFixed(1)}/5`);
    } else {
      items.push(`Dish rated ${dish.rating.toFixed(1)}/5`);
    }
    items.push(`${dish.prep_minutes} min prep`);
    if (dish.eta_minutes != null) items.push(`Estimated delivery in ${dish.eta_minutes} min`);
    items.push(`Price: ₹${dish.price}`);
    if (dish.allergens.length > 0) {
      items.push(`Declared allergens: ${dish.allergens.join(", ")}`);
    } else {
      items.push("No listed dataset allergens (not certified cross-contact safe)");
    }
    return items;
  }, [reasons, dish, badge.label]);

  const restaurantRating = dish.restaurant_rating ?? null;

  return (
    <article
      className={`group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-colors duration-150 hover:border-[var(--accent)]/45 hover:shadow-md ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div>
        {/* 1. Food Photograph (getDishImage via DishImage, 4:3, lazy below fold, attribution) */}
        <div className="relative">
          <DishImage
            dishId={dish.id}
            name={dish.name}
            cuisine={dish.cuisine}
            priority={priorityImage}
            showCredit={true}
            className={compact ? "mb-2.5" : "mb-3"}
          />

          {/* Favourite Button */}
          <button
            type="button"
            onClick={toggleFav}
            aria-pressed={fav}
            aria-label={
              fav ? `Remove ${dish.name} from favourites` : `Add ${dish.name} to favourites`
            }
            className={`absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              fav
                ? "border-red-200 bg-white text-red-600"
                : "border-white/50 bg-[#1c1917]/45 text-white hover:bg-white hover:text-red-600"
            }`}
          >
            <Heart className={`h-4 w-4 ${fav ? "fill-red-600" : ""}`} />
          </button>
        </div>

        {/* 9 & 10. Diet Classification + Jain Status */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${badge.cls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
              {badge.label}
            </span>
            {dish.jain_friendly && (
              <span className="rounded border border-teal-600/60 bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                JAIN
              </span>
            )}
          </div>

          {/* 6. Restaurant Rating */}
          <span
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums"
            title={
              restaurantRating != null
                ? `Restaurant rating: ${restaurantRating.toFixed(1)}/5`
                : `Dish rating: ${dish.rating.toFixed(1)}/5`
            }
          >
            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
            {restaurantRating != null ? restaurantRating.toFixed(1) : dish.rating.toFixed(1)}
            <span className="sr-only">
              {restaurantRating != null ? " restaurant rating" : " dish rating"}
            </span>
          </span>
        </div>

        {/* 2 & 3. Dish Name + Restaurant Name + 5. Price */}
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className={`font-bold text-[var(--ink)] ${compact ? "text-sm" : "text-base"}`}>
              {dish.name}
            </h3>
            <p className="mt-0.5 truncate text-xs font-medium text-[var(--muted)]">
              {dish.restaurant_name} · {dish.cuisine}
            </p>
          </div>
          <p className="shrink-0 text-base font-extrabold text-[var(--ink)] tabular-nums">
            ₹{dish.price}
          </p>
        </div>

        {/* 7, 8 & 11. Prep Time, Estimated Delivery Time, Spice Level */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--muted)] tabular-nums">
          <span className="inline-flex items-center gap-1" title="Preparation time">
            <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
            {dish.prep_minutes}m prep
          </span>
          <span className="inline-flex items-center gap-1" title="Estimated delivery time">
            <Clock className="h-3.5 w-3.5" />
            {dish.eta_minutes != null ? `${dish.eta_minutes}m ETA` : "ETA pending"}
          </span>
          <span
            className="inline-flex items-center gap-1"
            aria-label={`Spice level ${dish.spice_level} out of 5`}
          >
            <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
            Spice {dish.spice_level}/5
          </span>
        </div>

        {/* 12. Listed Allergen Information */}
        <div className="mt-2.5">
          {dish.allergens.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-900">
              Allergens: {dish.allergens.join(", ")}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] text-stone-700"
              title={
                dish.allergen_notice ??
                "No listed allergens in dataset — not certified freedom from cross-contact."
              }
            >
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
              No listed allergens
            </span>
          )}
        </div>

        {/* Concise inline recommendation chip (chatbot cards) */}
        {showInlineReason && whyItems.length > 0 && !showWhy && (
          <p className="mt-2 line-clamp-2 rounded-lg bg-[var(--accent-soft)]/55 px-2.5 py-1.5 text-[11px] leading-snug text-[var(--ink)]">
            <span className="font-semibold text-[var(--accent)]">Genie pick: </span>
            {whyItems.slice(0, 3).join(" · ")}
          </p>
        )}

        {/* Expandable "Why this recommendation" panel */}
        {showWhy && (
          <div className="mt-3 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/55 p-3 text-xs text-[var(--ink)]">
            <p className="font-bold text-[var(--accent)]">Why Genie recommends this</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
              {whyItems.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Expandable "View details" panel (includes debug-only original Dish ID) */}
        {showDetails && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[11px] text-[var(--muted)]">
            <div className="flex justify-between gap-2">
              <span>Dish rating</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {dish.rating.toFixed(1)} / 5
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Restaurant rating</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {restaurantRating != null ? `${restaurantRating.toFixed(1)} / 5` : "Not supplied"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Kitchen prep / Delivery ETA</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {dish.prep_minutes} min / {dish.eta_minutes != null ? `${dish.eta_minutes} min` : "—"}
              </span>
            </div>
            {dish.distance_km != null && (
              <div className="flex justify-between gap-2">
                <span>Distance</span>
                <span className="font-semibold text-[var(--ink)] tabular-nums">
                  {dish.distance_km} km
                </span>
              </div>
            )}
            <p className="border-t border-[var(--border)] pt-1.5 text-[10px] leading-relaxed text-amber-900">
              {dish.allergen_notice ??
                "Empty allergen lists mean no listed dataset allergens, not guaranteed cross-contact safety."}
            </p>
            {imgMeta.disclosure && (
              <p className="text-[10px] text-[var(--muted)]">{imgMeta.disclosure}</p>
            )}
            {resolvedCredit && (
              <p className="text-[10px] text-[var(--muted)]">
                Image: {resolvedCredit.photographer} · {resolvedCredit.source}
                {resolvedCredit.license ? ` (${resolvedCredit.license})` : ""}
              </p>
            )}
            {/* 4. Original Dish ID shown ONLY in this debug detail view */}
            <p className="border-t border-dashed border-[var(--border)] pt-1.5 font-mono text-[10px] text-stone-500">
              Debug ID: {dish.id} · Restaurant ID: {dish.restaurant_id}
            </p>
          </div>
        )}
      </div>

      {/* Action Footer: Why · Details · Compare · Ask · Add to Cart */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowWhy((prev) => !prev)}
            aria-expanded={showWhy}
            aria-label={`Why ${dish.name} is recommended`}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              showWhy
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--accent)]/50 hover:text-[var(--accent)]"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Why
          </button>
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            aria-label={`View details for ${dish.name}`}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              showDetails
                ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--ink)]/50"
            }`}
          >
            <Info className="h-3 w-3" />
            Details
          </button>
          {onCompare && (
            <button
              type="button"
              onClick={() => onCompare(dish, whyItems)}
              aria-pressed={isComparing}
              aria-label={
                isComparing
                  ? `Remove ${dish.name} from comparison`
                  : `Compare ${dish.name}`
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                isComparing
                  ? "border-sky-600 bg-sky-50 text-sky-800"
                  : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-sky-500/60 hover:text-sky-800"
              }`}
            >
              <GitCompareArrows className="h-3 w-3" />
              {isComparing ? "Added" : "Compare"}
            </button>
          )}
          {onAskFollowUp && (
            <button
              type="button"
              onClick={() => onAskFollowUp(dish)}
              aria-label={`Ask Genie a follow-up question about ${dish.name}`}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2 py-1 text-[11px] font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <MessageSquarePlus className="h-3 w-3" />
              Ask
            </button>
          )}
        </div>

        {onAdd && (
          <button
            type="button"
            disabled={!dish.restaurant_is_currently_open || adding}
            onClick={() => void onAdd(dish.id)}
            aria-label={`Add ${dish.name} to cart`}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            <Plus className="h-3.5 w-3.5" />
            {adding ? "Adding..." : dish.restaurant_is_currently_open ? "Add to Cart" : "Closed"}
          </button>
        )}
      </div>
    </article>
  );
}
