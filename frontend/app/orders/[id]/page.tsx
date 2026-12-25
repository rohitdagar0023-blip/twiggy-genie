"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FastForward, MapPin, RefreshCw, XCircle } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { OrderTracker } from "@/components/OrderTracker";
import { StateIllustration } from "@/components/StateIllustration";
import { advanceOrderStatus, cancelOrderRequest, fetchOrderById } from "@/lib/api";
import type { OrderResponse } from "@/lib/types";

export default function OrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";
  const { token, user } = useAuth();

  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!token || !orderId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrderById(token, orderId, true);
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order.");
    } finally {
      setLoading(false);
    }
  }, [token, orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const handleAdvance = async () => {
    if (!token || !order) return;
    setActing(true);
    setError(null);
    try {
      setOrder(await advanceOrderStatus(token, order.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not advance order.");
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async () => {
    if (!token || !order) return;
    setActing(true);
    setError(null);
    try {
      setOrder(await cancelOrderRequest(token, order.id, "Cancelled by user"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order.");
    } finally {
      setActing(false);
    }
  };

  const canCancel =
    order && ["PLACED", "ACCEPTED", "PREPARING"].includes(order.status);
  const canAdvance =
    order && !["DELIVERED", "CANCELLED"].includes(order.status);

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">Sign in to track this order</h1>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to orders
        </Link>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadOrder()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[#f2ece4]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70">
          <StateIllustration
            compact
            src="/images/states/network-error.svg"
            alt="Order load error"
            title="Unable to fetch order updates"
            description={error}
          />
        </div>
      )}

      {order && (
        <>
          {order.status === "PLACED" && (
            <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
              <img
                src="/images/states/order-placed.svg"
                alt="Order placed successfully"
                width={96}
                height={74}
                className="h-auto w-24 shrink-0 select-none"
              />
              <div>
                <p className="text-sm font-bold text-emerald-900">Order confirmed & placed!</p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  Your purchase-time snapshot is locked. Track progress live below.
                </p>
              </div>
            </div>
          )}
          <header className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
            <div className="space-y-1.5">
              <p className="font-mono text-xs text-[var(--muted)]">Order {order.id}</p>
              <h1 className="text-2xl font-bold text-[var(--ink)]">{order.restaurant_name}</h1>
              <p className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                <MapPin className="h-3.5 w-3.5" />
                {order.delivery_address_snapshot}
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-[var(--ink)]">₹{order.total_amount}</p>
              <p className="text-xs text-[var(--muted)]">ETA {order.eta_minutes} min</p>
            </div>
          </header>

          <OrderTracker status={order.status} />

          <div className="flex flex-wrap items-center gap-3">
            {canAdvance && (
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleAdvance()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <FastForward className="h-3.5 w-3.5" />
                Advance simulated stage
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleCancel()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel order
              </button>
            )}
          </div>

          <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold text-[var(--ink)]">Purchase-Time Snapshot</h2>
              <ul className="mt-4 divide-y divide-[var(--border)] text-xs">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-[var(--ink)]">{item.dish_name_snapshot}</p>
                      <p className="text-[var(--muted)]">
                        {item.quantity} × ₹{item.unit_price_snapshot}
                      </p>
                    </div>
                    <span className="font-bold text-[var(--ink)]">₹{item.line_total}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex justify-between border-t border-[var(--border)] pt-3 text-sm font-bold">
                <span>Total Paid</span>
                <span>₹{order.total_amount}</span>
              </div>
            </div>

            <div className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold text-[var(--ink)]">Lifecycle Timeline</h2>
              <ol className="mt-4 space-y-3 border-l-2 border-[var(--border)] pl-4 text-xs">
                {order.events.map((ev) => (
                  <li key={ev.id} className="space-y-0.5">
                    <p className="font-semibold text-[var(--ink)]">
                      {ev.event_type.replaceAll("_", " ")}
                      {ev.to_status ? ` → ${ev.to_status}` : ""}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {new Date(ev.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
