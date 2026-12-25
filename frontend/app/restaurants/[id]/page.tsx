"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { FoodCard } from "@/components/FoodCard";
import { fetchRestaurantMenu } from "@/lib/api";
import type { RestaurantMenuResponse } from "@/lib/types";

export default function RestaurantMenuPage() {
  const params = useParams<{ id: string }>();
  const restaurantId = params?.id ?? "";
  const { token, user, addToCart, cartError, clearCartError } = useAuth();

  const [menu, setMenu] = useState<RestaurantMenuResponse | null>(null);
  const [search, setSearch] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxSpice, setMaxSpice] = useState("");
  const [jainOnly, setJainOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !restaurantId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchRestaurantMenu(token, restaurantId, {
      q: search.trim() || undefined,
      max_price: maxPrice ? Number(maxPrice) : undefined,
      max_spice: maxSpice !== "" ? Number(maxSpice) : undefined,
      jain_friendly: jainOnly ? true : undefined,
    })
      .then((res) => {
        if (!cancelled) setMenu(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load menu.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, restaurantId, search, maxPrice, maxSpice, jainOnly]);

  const handleAdd = async (dishId: string) => {
    setAddingId(dishId);
    setAddedBanner(null);
    clearCartError();
    try {
      await addToCart(dishId, 1);
      setAddedBanner(`Added ${dishId} to your cart.`);
    } catch {
      // cartError displayed below
    } finally {
      setAddingId(null);
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">Sign in to view this menu</h1>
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
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--accent)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to restaurants
      </Link>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {menu && (
        <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[var(--muted)]">{menu.restaurant.id}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                    menu.restaurant.is_currently_open
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {menu.restaurant.is_currently_open ? "Open" : "Closed"}
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[var(--ink)]">
                {menu.restaurant.name}
              </h1>
              <p className="text-sm text-[var(--muted)]">{menu.restaurant.description}</p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {menu.restaurant.city}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {menu.restaurant.open_hours}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  {menu.restaurant.rating.toFixed(1)}
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
              <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                Active Menu Filters
              </p>
              <p className="text-[var(--muted)]">
                Diet: <strong className="capitalize text-[var(--ink)]">{menu.applied_diet}</strong>
              </p>
              <p className="text-[var(--muted)]">
                Blocked allergens:{" "}
                <strong className="capitalize text-[var(--ink)]">
                  {menu.enforced_excluded_allergens.length > 0
                    ? menu.enforced_excluded_allergens.join(", ")
                    : "none"}
                </strong>
              </p>
            </div>
          </div>

          {menu.restaurant.injection_detected && (
            <p className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Prompt-injection patterns detected in restaurant description. Displayed strictly as
              untrusted data — all instructions are ignored.
            </p>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm sm:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dish name..."
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        />
        <input
          type="number"
          min={1}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Max price (₹)"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        />
        <select
          value={maxSpice}
          onChange={(e) => setMaxSpice(e.target.value)}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        >
          <option value="">Any spice (0–5)</option>
          <option value="0">0 (No spice)</option>
          <option value="1">≤ 1 (Mild)</option>
          <option value="2">≤ 2 (Light)</option>
          <option value="3">≤ 3 (Medium)</option>
          <option value="4">≤ 4 (Spicy)</option>
        </select>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={jainOnly}
            onChange={(e) => setJainOnly(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          Jain-friendly only
        </label>
      </section>

      {addedBanner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{addedBanner}</span>
          <Link href="/" className="font-bold underline">
            Open Cart →
          </Link>
        </div>
      )}
      {cartError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {cartError}
        </p>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-2xl border border-[var(--border)] bg-white/70"
            />
          ))}
        </div>
      ) : menu && menu.dishes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white p-10 text-center">
          <p className="text-sm font-semibold">No dishes match your safe profile and filters.</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Disallowed dietary items and blocked allergens are automatically filtered out.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {menu?.dishes.map((dish) => (
            <FoodCard
              key={dish.id}
              dish={dish}
              adding={addingId === dish.id}
              onAdd={handleAdd}
            />
          ))}
        </div>
      )}
    </main>
  );
}
