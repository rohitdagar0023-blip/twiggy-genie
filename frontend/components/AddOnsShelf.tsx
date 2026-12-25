"use client";

import { Plus, Sparkles } from "lucide-react";
import type { RecommendedDishItem } from "@/lib/types";

interface AddOnsShelfProps {
  items: RecommendedDishItem[];
  budgetRemaining?: number | null;
  addingDishId?: string | null;
  onAdd: (item: RecommendedDishItem) => void;
}

/**
 * Optional "Complement Your Cart" shelf showing safe same-restaurant additions.
 * Never auto-adds items; user chooses explicitly.
 */
export function AddOnsShelf({
  items,
  budgetRemaining = null,
  addingDishId = null,
  onAdd,
}: AddOnsShelfProps) {
  if (!items.length) return null;

  return (
    <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
          <Sparkles className="h-3.5 w-3.5" />
          Complement your cart
        </span>
        {budgetRemaining !== null && (
          <span className="text-[10px] font-medium text-[var(--muted)] tabular-nums">
            ₹{budgetRemaining} left
          </span>
        )}
      </div>
      <p className="text-[10px] text-[var(--muted)]">
        Optional safe picks from the same restaurant — never auto-added.
      </p>

      <ul className="space-y-2">
        {items.map((item) => {
          const d = item.dish;
          const busy = addingDishId === d.id;
          return (
            <li
              key={d.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-white px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--ink)]">{d.name}</p>
                <p className="truncate text-[10px] text-[var(--muted)] tabular-nums">
                  ₹{d.price} · ★ {d.rating.toFixed(1)}
                  {d.allergens.length === 0 ? " · No listed allergens" : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAdd(item)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent)] hover:text-white disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                {busy ? "Adding…" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
