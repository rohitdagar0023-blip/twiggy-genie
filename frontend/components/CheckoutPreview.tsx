"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, MapPin, ShieldCheck } from "lucide-react";
import type { OrderPreviewResponse } from "@/lib/types";

interface CheckoutPreviewProps {
  preview: OrderPreviewResponse;
  submitting?: boolean;
  error?: string | null;
  onConfirm: (opts: {
    confirmed: boolean;
    secondConfirmed: boolean;
    budgetOverrideApproved: boolean;
  }) => Promise<void> | void;
  onCancel?: () => void;
}

export function CheckoutPreview({
  preview,
  submitting = false,
  error = null,
  onConfirm,
  onCancel,
}: CheckoutPreviewProps) {
  const [firstConfirmed, setFirstConfirmed] = useState(false);
  const [secondConfirmed, setSecondConfirmed] = useState(false);
  const [budgetApproved, setBudgetApproved] = useState(false);

  const canPlace =
    firstConfirmed &&
    (!preview.requires_second_confirm || secondConfirmed) &&
    (!preview.requires_budget_approval || budgetApproved) &&
    !submitting;

  return (
    <section className="animate-fade-up rounded-2xl border-2 border-[var(--accent)]/30 bg-white p-3.5 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
            <ShieldCheck className="h-4 w-4" />
            Order Confirmation Required
          </p>
          <h3 className="mt-1 text-lg font-bold text-[var(--ink)]">{preview.restaurant_name}</h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">
          <Clock className="h-3.5 w-3.5" />
          {preview.eta_minutes} min ETA
        </span>
      </div>

      <p className="mt-2 flex items-start gap-1.5 break-words text-xs text-[var(--muted)]">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{preview.delivery_address}</span>
      </p>

      <ul className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3">
        {preview.items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-2 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-[var(--ink)]">
                {item.quantity} × {item.dish_name}
              </p>
              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                ₹{item.current_menu_price} current price
                {item.price_changed && (
                  <span className="ml-1.5 font-semibold text-amber-800">
                    (updated from ₹{item.unit_price_snapshot})
                  </span>
                )}
              </p>
            </div>
            <span className="shrink-0 font-semibold text-[var(--ink)] tabular-nums">
              ₹{item.line_total}
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-3 space-y-1 text-xs text-[var(--muted)] tabular-nums">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd className="font-medium text-[var(--ink)]">₹{preview.subtotal_amount}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Delivery fee</dt>
          <dd className="font-medium text-[var(--ink)]">₹{preview.delivery_fee}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Packaging fee</dt>
          <dd className="font-medium text-[var(--ink)]">₹{preview.packaging_fee}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Taxes</dt>
          <dd className="font-medium text-[var(--ink)]">₹{preview.tax_amount}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Valid discounts</dt>
          <dd className="font-medium text-emerald-700">₹0 (none active)</dd>
        </div>
        <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold text-[var(--ink)]">
          <dt>Final Payable Total</dt>
          <dd>₹{preview.total_amount}</dd>
        </div>
      </dl>

      {preview.allergen_notice && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
          {preview.allergen_notice}
        </p>
      )}

      {preview.warnings.length > 0 && (
        <div className="mt-3 space-y-1 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
          {preview.warnings.map((w, i) => (
            <p key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      <div className="mt-4 space-y-2.5 text-xs">
        <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] p-3">
          <input
            type="checkbox"
            checked={firstConfirmed}
            onChange={(e) => setFirstConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
          />
          <span>
            I confirm this order of <strong>₹{preview.total_amount}</strong> to the address above.
          </span>
        </label>

        {preview.requires_budget_approval && (
          <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <input
              type="checkbox"
              checked={budgetApproved}
              onChange={(e) => setBudgetApproved(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>
              I explicitly approve exceeding my saved budget of ₹{preview.profile_budget}.
            </span>
          </label>
        )}

        {preview.requires_second_confirm && (
          <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3">
            <input
              type="checkbox"
              checked={secondConfirmed}
              onChange={(e) => setSecondConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>
              High-value confirmation: I confirm placing this order above ₹2,000.
            </span>
          </label>
        )}
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <img
            src="/images/states/checkout-error.svg"
            alt="Checkout failure"
            width={56}
            height={44}
            className="h-11 w-14 shrink-0 object-contain"
          />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold text-[var(--muted)] transition hover:bg-[#f2ece4] sm:w-auto"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          disabled={!canPlace}
          onClick={() =>
            void onConfirm({
              confirmed: firstConfirmed,
              secondConfirmed,
              budgetOverrideApproved: budgetApproved,
            })
          }
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-stone-300 sm:w-auto"
        >
          <CheckCircle2 className="h-4 w-4" />
          {submitting ? "Placing Order..." : "Confirm & Place Order"}
        </button>
      </div>

      <p className="mt-2.5 text-[10px] text-[var(--muted)]">
        Confirmation ID{" "}
        <span className="font-mono font-semibold text-[var(--ink)]">
          {preview.confirmation_token.slice(0, 8)}…
        </span>{" "}
        expires at {new Date(preview.confirmation_expires_at).toLocaleTimeString()} (single-use,
        bound to cart v{preview.cart_version}).
      </p>
    </section>
  );
}
