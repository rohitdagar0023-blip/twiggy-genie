"use client";

import { AlertTriangle, Clock, Flame, Plus, Star } from "lucide-react";
import type { Dish } from "@/lib/types";

interface FoodCardProps {
  dish: Dish;
  onAdd?: (dishId: string) => Promise<void> | void;
  adding?: boolean;
  compact?: boolean;
}

const VEG_BADGE: Record<Dish["veg_type"], { label: string; cls: string }> = {
  veg: { label: "VEG", cls: "border-emerald-600 text-emerald-700 bg-emerald-50" },
  egg: { label: "EGG", cls: "border-amber-600 text-amber-700 bg-amber-50" },
  nonveg: { label: "NON-VEG", cls: "border-red-600 text-red-700 bg-red-50" },
};

export function FoodCard({ dish, onAdd, adding = false, compact = false }: FoodCardProps) {
  const badge = VEG_BADGE[dish.veg_type];

  return (
    <article
      className={`animate-fade-up rounded-2xl border border-[var(--border)] bg-[var(--card)] transition hover:-translate-y-0.5 hover:shadow-md ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${badge.cls}`}
            >
              {badge.label}
            </span>
            {dish.jain_friendly && (
              <span className="rounded border border-teal-500 bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                JAIN
              </span>
            )}
            <span className="text-[11px] font-mono text-[var(--muted)]">{dish.id}</span>
          </div>

          <h3 className={`font-semibold text-[var(--ink)] ${compact ? "text-sm" : "text-base"}`}>
            {dish.name}
          </h3>

          <p className="text-xs text-[var(--muted)]">
            {dish.restaurant_name} · {dish.cuisine}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-base font-bold text-[var(--ink)]">₹{dish.price}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
            {dish.rating.toFixed(1)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
          Spice {dish.spice_level}/5
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {dish.eta_minutes ? `${dish.eta_minutes} min ETA` : `${dish.prep_minutes} min prep`}
        </span>
        {dish.allergens.length > 0 ? (
          <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-800">
            Contains: {dish.allergens.join(", ")}
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600"
            title={dish.allergen_notice ?? "No allergens listed in dataset"}
          >
            <AlertTriangle className="h-3 w-3" />
            No listed allergens
          </span>
        )}
      </div>

      {dish.allergen_notice && !compact && (
        <p className="mt-2.5 rounded-xl bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900">
          {dish.allergen_notice}
        </p>
      )}

      {onAdd && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <span
            className={`text-[11px] font-medium ${
              dish.restaurant_is_currently_open ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {dish.restaurant_is_currently_open ? "Open for ordering" : "Currently closed"}
          </span>
          <button
            type="button"
            disabled={!dish.restaurant_is_currently_open || adding}
            onClick={() => void onAdd(dish.id)}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            <Plus className="h-3.5 w-3.5" />
            {adding ? "Adding..." : "Add to Cart"}
          </button>
        </div>
      )}
    </article>
  );
}
