"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, Clock, ShoppingBag, X } from "lucide-react";
import type { CartResponse, OrderPreviewResponse, RecommendedDishItem } from "@/lib/types";
import { AddOnsShelf } from "./AddOnsShelf";
import { CartItem } from "./CartItem";
import { StateIllustration } from "./StateIllustration";

interface CartPanelProps {
  cart: CartResponse;
  preview?: OrderPreviewResponse | null;
  loading?: boolean;
  error?: string | null;
  isAuthenticated: boolean;
  onUpdateQty: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
  onPreviewOrder?: () => void;
  previewLoading?: boolean;
  suggestions?: RecommendedDishItem[];
  budgetRemaining?: number | null;
  addingSuggestionId?: string | null;
  onAddSuggestion?: (item: RecommendedDishItem) => void;
  onClose?: () => void;
}

export function CartPanel({
  cart,
  preview,
  loading = false,
  error = null,
  isAuthenticated,
  onUpdateQty,
  onRemove,
  onPreviewOrder,
  previewLoading = false,
  suggestions = [],
  budgetRemaining = null,
  addingSuggestionId = null,
  onAddSuggestion,
  onClose,
}: CartPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const hasPreview = Boolean(preview && preview.cart_version === cart.cart_version);
  const deliveryFee = hasPreview ? preview!.delivery_fee : null;
  const packagingFee = hasPreview ? preview!.packaging_fee : null;
  const taxAmount = hasPreview ? preview!.tax_amount : null;
  const totalAmount = hasPreview ? preview!.total_amount : cart.subtotal_amount;

  return (
    <aside className="flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-bold text-[var(--ink)]">Live Cart</h2>
        </div>
        <div className="flex items-center gap-2">
          {isAuthenticated && cart.items.length > 0 && (
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3000);
                  return;
                }
                setConfirmClear(false);
                for (const item of cart.items) {
                  onRemove(item.id);
                }
              }}
              className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition ${
                confirmClear
                  ? "bg-red-100 text-red-700"
                  : "text-[var(--muted)] hover:bg-[#f2ece4] hover:text-red-600"
              }`}
            >
              {confirmClear ? "Clear?" : "Clear"}
            </button>
          )}
          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
            {cart.item_count}
          </span>
          {onClose && (
            <button
              type="button"
              aria-label="Close cart"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-[#f2ece4] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!isAuthenticated ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center">
            <p className="text-xs text-[var(--muted)]">
              Sign in to sync your live cart, dietary profile, and checkout.
            </p>
            <Link
              href="/login"
              className="mt-3 inline-block rounded-xl bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              Log in
            </Link>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] bg-white/70">
            <StateIllustration
              compact
              src="/images/states/empty-cart.svg"
              alt="Empty cart"
              title="Your cart is empty"
              description="Add dishes from Discover or ask Tadka for safe recommendations."
              action={
                <Link
                  href="/restaurants"
                  className="inline-block rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
                >
                  Browse restaurants
                </Link>
              }
            />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-semibold text-[var(--ink)]">
                  {cart.restaurant_name ?? cart.restaurant_id}
                </span>
                {cart.restaurant_is_currently_open === false && (
                  <span className="shrink-0 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700">
                    Closed
                  </span>
                )}
              </div>
              {cart.eta_minutes !== null && (
                <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" />
                  {cart.eta_minutes} min
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <CartItem
                  key={item.id}
                  item={item}
                  disabled={loading}
                  onUpdateQty={onUpdateQty}
                  onRemove={onRemove}
                />
              ))}
            </div>

            {cart.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                {cart.warnings.map((w, idx) => (
                  <p key={idx} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}

            {onAddSuggestion && suggestions.length > 0 && (
              <AddOnsShelf
                items={suggestions}
                budgetRemaining={budgetRemaining}
                addingDishId={addingSuggestionId}
                onAdd={onAddSuggestion}
              />
            )}
          </>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      {isAuthenticated && cart.items.length > 0 && (
        <div className="space-y-3 border-t border-[var(--border)] bg-[var(--surface)] p-4">
          <dl className="space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Subtotal ({cart.item_count} item{cart.item_count === 1 ? "" : "s"})</dt>
              <dd className="font-medium text-[var(--ink)]">₹{cart.subtotal_amount}</dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Delivery fee</dt>
              <dd className="font-medium text-[var(--ink)]">
                {deliveryFee !== null ? `₹${deliveryFee}` : "At preview"}
              </dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Packaging fee</dt>
              <dd className="font-medium text-[var(--ink)]">
                {packagingFee !== null ? `₹${packagingFee}` : "At preview"}
              </dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Taxes</dt>
              <dd className="font-medium text-[var(--ink)]">
                {taxAmount !== null ? `₹${taxAmount}` : "At preview"}
              </dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Valid discounts</dt>
              <dd className="font-medium text-emerald-700">₹0 (none active)</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold text-[var(--ink)]">
              <dt>{hasPreview ? "Final Payable Total" : "Estimated Subtotal"}</dt>
              <dd>₹{totalAmount}</dd>
            </div>
          </dl>

          {!hasPreview && (
            <p className="text-[10px] text-[var(--muted)]">
              Click Preview Order to lock live prices, exact charges &amp; a 5-min confirmation ID.
            </p>
          )}

          {onPreviewOrder && (
            <button
              type="button"
              disabled={loading || previewLoading || cart.restaurant_is_currently_open === false}
              onClick={onPreviewOrder}
              className="min-h-[44px] w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              {cart.restaurant_is_currently_open === false
                ? "Restaurant closed"
                : previewLoading
                  ? "Checking safety & total..."
                  : hasPreview
                    ? "Refresh Preview"
                    : "Preview Order"}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
