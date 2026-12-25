"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { OrderCardSkeleton } from "@/components/Skeletons";
import { StateIllustration } from "@/components/StateIllustration";
import { fetchOrders } from "@/lib/api";
import type { OrderResponse, OrderStatus } from "@/lib/types";

const STATUS_STYLE: Record<OrderStatus, string> = {
  PLACED: "bg-blue-50 text-blue-700",
  ACCEPTED: "bg-indigo-50 text-indigo-700",
  PREPARING: "bg-amber-50 text-amber-800",
  OUT_FOR_DELIVERY: "bg-orange-100 text-[var(--accent)]",
  DELIVERED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-red-50 text-red-700",
};

export default function OrdersHistoryPage() {
  const { token, user } = useAuth();
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchOrders(token)
      .then((res) => {
        if (!cancelled) setOrders(res.items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load orders.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
          History
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[var(--ink)]">Your orders</h1>
      </header>

      {!user ? (
        <div className="rounded-3xl border border-[var(--border)] bg-white p-10 text-center shadow-sm">
          <h2 className="text-lg font-bold">Sign in to view order history</h2>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50/70">
          <StateIllustration
            compact
            src="/images/states/network-error.svg"
            alt="Network error"
            title="Couldn't load your orders"
            description={error}
          />
        </div>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <OrderCardSkeleton key={n} />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-white">
          <StateIllustration
            src="/images/states/empty-cart.svg"
            alt="No orders yet"
            title="No orders placed yet"
            description="Ask Genie or browse restaurants to place your first confirmed order."
            action={
              <Link
                href="/restaurants"
                className="inline-block rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
              >
                Explore restaurants
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-white p-5 transition hover:border-[var(--accent)]/50 hover:shadow-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[var(--ink)]">
                      {order.restaurant_name}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[order.status]}`}
                    >
                      {order.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    {order.items.map((i) => `${i.quantity}× ${i.dish_name_snapshot}`).join(", ")}
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">
                    {new Date(order.created_at).toLocaleString()} · ETA {order.eta_minutes} min
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-bold text-[var(--ink)]">
                    ₹{order.total_amount}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--muted)]" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
