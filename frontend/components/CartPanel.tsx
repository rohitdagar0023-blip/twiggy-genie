"use client";

import Link from "next/link";
import { AlertCircle, Clock, ShoppingBag } from "lucide-react";
import type { CartResponse, OrderPreviewResponse } from "@/lib/types";
import { CartItem } from "./CartItem";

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
}: CartPanelProps) {
  const deliveryFee = preview?.delivery_fee ?? 0;
  const packagingFee = preview?.packaging_fee ?? 0;
  const taxAmount = preview?.tax_amount ?? 0;
  const totalAmount = preview?.total_amount ?? cart.subtotal_amount;

  return (
    <aside className="flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-bold text-[var(--ink)]">Live Cart</h2>
        </div>
        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
          {cart.item_count}
        </span>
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
          <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center">
            <ShoppingBag className="mx-auto h-8 w-8 text-stone-300" />
            <p className="mt-2 text-sm font-medium text-[var(--ink)]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Add dishes from Discover or ask Genie for safe recommendations.
            </p>
            <Link
              href="/restaurants"
              className="mt-3 inline-block rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
            >
              Browse restaurants
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs text-[var(--muted)]">
              <span className="font-semibold text-[var(--ink)]">
                {cart.restaurant_name ?? cart.restaurant_id}
              </span>
              {cart.eta_minutes !== null && (
                <span className="inline-flex items-center gap-1">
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
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Subtotal</dt>
              <dd className="font-medium text-[var(--ink)]">₹{cart.subtotal_amount}</dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Delivery fee</dt>
              <dd className="font-medium text-[var(--ink)]">₹{deliveryFee}</dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Packaging fee</dt>
              <dd className="font-medium text-[var(--ink)]">₹{packagingFee}</dd>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <dt>Taxes</dt>
              <dd className="font-medium text-[var(--ink)]">₹{taxAmount}</dd>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold text-[var(--ink)]">
              <dt>Total</dt>
              <dd>₹{totalAmount}</dd>
            </div>
          </dl>

          {onPreviewOrder && (
            <button
              type="button"
              disabled={loading || previewLoading}
              onClick={onPreviewOrder}
              className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {previewLoading ? "Checking safety & total..." : "Preview Order"}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
