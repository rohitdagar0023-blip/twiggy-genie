"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { RestaurantCard } from "@/components/RestaurantCard";
import { RestaurantCardSkeleton } from "@/components/Skeletons";
import { StateIllustration } from "@/components/StateIllustration";
import { fetchRestaurants } from "@/lib/api";
import { CITIES, CUISINES, type RestaurantSummary } from "@/lib/types";

function RestaurantsDiscoveryInner() {
  const searchParams = useSearchParams();
  const { token, user } = useAuth();

  const [city, setCity] = useState<string>(searchParams.get("city") ?? "");
  const [cuisine, setCuisine] = useState<string>(searchParams.get("cuisine") ?? "");
  const [query, setQuery] = useState<string>("");
  const [minRating, setMinRating] = useState<string>("");
  const [onlyOpen, setOnlyOpen] = useState<boolean>(true);
  const [items, setItems] = useState<RestaurantSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user && !city) {
      setCity(user.profile.city);
    }
  }, [user, city]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchRestaurants(token, {
      city: city || undefined,
      cuisine: cuisine || undefined,
      q: query.trim() || undefined,
      min_rating: minRating ? Number(minRating) : undefined,
      is_open: onlyOpen ? true : undefined,
      limit: 60,
    })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load restaurants.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, city, cuisine, query, minRating, onlyOpen]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            Live Catalog
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[var(--ink)]">
            Discover restaurants
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Real-time open status, Haversine ETA, and untrusted-text screening straight from the
            Commerce API.
          </p>
        </div>
        {user && (
          <span className="rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--muted)]">
            Showing {total} result{total === 1 ? "" : "s"}
          </span>
        )}
      </header>

      {!user ? (
        <div className="rounded-3xl border border-[var(--border)] bg-white p-10 text-center shadow-sm">
          <h2 className="text-lg font-bold">Sign in to browse live restaurants</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Restaurant discovery requires authentication so results respect your saved city, diet,
            and allergen profile.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-[var(--border)] px-5 py-2 text-sm font-semibold"
            >
              Sign up
            </Link>
          </div>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurant name or cuisine..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="">Profile city ({user.profile.city})</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="">All cuisines</option>
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <select
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                className="bg-transparent text-xs font-medium outline-none"
              >
                <option value="">Any rating</option>
                <option value="3.5">3.5+</option>
                <option value="4.0">4.0+</option>
                <option value="4.5">4.5+</option>
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={onlyOpen}
                  onChange={(e) => setOnlyOpen(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Open
              </label>
            </div>
          </section>

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50/70">
              <StateIllustration
                compact
                src="/images/states/network-error.svg"
                alt="Network error"
                title="Couldn't load restaurants"
                description={error}
              />
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <RestaurantCardSkeleton key={n} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white">
              <StateIllustration
                src="/images/states/no-results.svg"
                alt="No restaurants found"
                title="No restaurants match your filters"
                description="Try clearing cuisine or rating filters, or turn off Open-only."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((restaurant) => (
                <RestaurantCard key={restaurant.id} restaurant={restaurant} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default function RestaurantsDiscoveryPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="h-96 animate-pulse rounded-3xl border border-[var(--border)] bg-white/70" />
        </main>
      }
    >
      <RestaurantsDiscoveryInner />
    </Suspense>
  );
}
