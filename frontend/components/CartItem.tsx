"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import type { CartItemData } from "@/lib/types";

interface CartItemProps {
  item: CartItemData;
  disabled?: boolean;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
}

export function CartItem({ item, disabled = false, onUpdateQty, onRemove }: CartItemProps) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--ink)]">{item.dish_name}</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            ₹{item.current_menu_price} each
            {item.price_changed && (
              <span className="ml-1.5 font-medium text-amber-700">
                (was ₹{item.unit_price_snapshot})
              </span>
            )}
          </p>
        </div>
        <p className="shrink-0 text-sm font-bold text-[var(--ink)]">₹{item.line_total}</p>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-white">
          <button
            type="button"
            disabled={disabled}
            aria-label={`Decrease quantity for ${item.dish_name}`}
            onClick={() => onUpdateQty(item.id, item.quantity - 1)}
            className="flex h-9 w-9 items-center justify-center text-[var(--muted)] transition hover:text-[var(--accent)] disabled:opacity-40 sm:h-8 sm:w-8"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[1.75rem] text-center text-xs font-semibold tabular-nums">
            {item.quantity}
          </span>
          <button
            type="button"
            disabled={disabled || item.quantity >= 50}
            aria-label={`Increase quantity for ${item.dish_name}`}
            onClick={() => onUpdateQty(item.id, item.quantity + 1)}
            className="flex h-9 w-9 items-center justify-center text-[var(--muted)] transition hover:text-[var(--accent)] disabled:opacity-40 sm:h-8 sm:w-8"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-label={`Remove ${item.dish_name}`}
          onClick={() => onRemove(item.id)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 sm:h-8 sm:w-8"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
