"use client";

import { useState } from "react";
import { GitCompareArrows, Plus, Sparkles, Star, X } from "lucide-react";
import type { Dish } from "@/lib/types";
import { DishImage } from "./DishImage";

export interface ComparableDishItem {
  dish: Dish;
  reasons?: string[];
}

interface CompareTrayProps {
  items: ComparableDishItem[];
  onRemove: (dishId: string) => void;
  onClear: () => void;
  onAddDish?: (dishId: string) => Promise<void> | void;
  onAskCompare?: (dishes: Dish[]) => void;
  addingDishId?: string | null;
}

/**
 * Compact sticky tray and expandable side-by-side comparison modal
 * for 2-3 dishes returned from real Twiggy MCP tool results.
 */
export function CompareTray({
  items,
  onRemove,
  onClear,
  onAddDish,
  onAskCompare,
  addingDishId = null,
}: CompareTrayProps) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/70 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-bold text-[var(--accent)]">
            <GitCompareArrows className="h-3.5 w-3.5" />
            Compare ({items.length}/3)
          </span>
          {items.map(({ dish }) => (
            <span
              key={dish.id}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--ink)]"
            >
              <span className="max-w-[110px] truncate">{dish.name}</span>
              <button
                type="button"
                aria-label={`Remove ${dish.name} from comparison`}
                onClick={() => onRemove(dish.id)}
                className="text-[var(--muted)] hover:text-red-600"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg bg-[var(--ink)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-stone-800"
          >
            View table
          </button>
        </div>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compare selected dishes"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Compare dishes side-by-side
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Prices, ratings, ETAs, diet, and allergen lists come strictly from Twiggy MCP
                  results. Photos resolve locally via getDishImage().
                </p>
              </div>
              <button
                type="button"
                aria-label="Close comparison"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(({ dish, reasons }) => (
                <div
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5"
                >
                  <div>
                    <DishImage
                      dishId={dish.id}
                      name={dish.name}
                      cuisine={dish.cuisine}
                      showCredit
                      className="mb-3"
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--ink)]">{dish.name}</h3>
                        <p className="text-[11px] text-[var(--muted)]">
                          {dish.restaurant_name} · {dish.cuisine}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${dish.name}`}
                        onClick={() => onRemove(dish.id)}
                        className="text-[var(--muted)] hover:text-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <dl className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-2.5 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Price</dt>
                        <dd className="font-bold text-[var(--ink)]">₹{dish.price}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Rating</dt>
                        <dd className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {(dish.restaurant_rating ?? dish.rating).toFixed(1)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Prep / ETA</dt>
                        <dd className="font-medium text-[var(--ink)]">
                          {dish.prep_minutes}m /{" "}
                          {dish.eta_minutes != null ? `${dish.eta_minutes}m` : "—"}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Diet</dt>
                        <dd className="font-medium uppercase text-[var(--ink)]">
                          {dish.veg_type}
                          {dish.jain_friendly ? " · Jain" : ""}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Spice</dt>
                        <dd className="font-medium text-[var(--ink)]">{dish.spice_level} / 5</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-[var(--muted)]">Allergens</dt>
                        <dd className="text-right font-medium text-[var(--ink)]">
                          {dish.allergens.length > 0
                            ? dish.allergens.join(", ")
                            : "None listed"}
                        </dd>
                      </div>
                    </dl>

                    {reasons && reasons.length > 0 && (
                      <p className="mt-2.5 rounded-lg bg-[var(--accent-soft)]/60 px-2.5 py-1.5 text-[11px] text-[var(--ink)]">
                        {reasons.join(" · ")}
                      </p>
                    )}
                  </div>

                  {onAddDish && (
                    <button
                      type="button"
                      disabled={!dish.restaurant_is_currently_open || addingDishId === dish.id}
                      onClick={() => void onAddDish(dish.id)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:bg-stone-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {addingDishId === dish.id
                        ? "Adding..."
                        : dish.restaurant_is_currently_open
                          ? "Add to Cart"
                          : "Closed"}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {onAskCompare && items.length >= 2 && (
              <div className="mt-4 flex justify-end border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    onAskCompare(items.map((i) => i.dish));
                    setOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask Genie to recommend one
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
