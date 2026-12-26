"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Clock, MapPin, RotateCcw, Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { RestaurantCard } from "@/components/RestaurantCard";
import { RestaurantCardSkeleton } from "@/components/Skeletons";
import { StateIllustration } from "@/components/StateIllustration";
import { fetchPublicCatalogPreview, fetchRestaurants } from "@/lib/api";
import { CITIES, CUISINES, type RestaurantSummary } from "@/lib/types";

const LATE_NIGHT_CITIES = new Set(["Mumbai", "Hyderabad", "Chennai"]);

function RestaurantsDiscoveryInner() {
  const searchParams = useSearchParams();
  const { token, user } = useAuth();
  const initializedRef = useRef(false);

  const paramCity = searchParams.get("city") ?? "";
  const paramCuisine = searchParams.get("cuisine") ?? "";

  const [city, setCity] = useState<string>(paramCity);
  const [cuisine, setCuisine] = useState<string>(paramCuisine);
  const [query, setQuery] = useState<string>("");
  const [minRating, setMinRating] = useState<string>("");
  const [onlyOpen, setOnlyOpen] = useState<boolean>(true);
  const [closedFallbackActive, setClosedFallbackActive] = useState<boolean>(false);
  const [items, setItems] = useState<RestaurantSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync URL query params when navigating between Discover links
  useEffect(() => {
    if (paramCity) {
      setCity(paramCity);
      initializedRef.current = true;
    }
    if (paramCuisine) setCuisine(paramCuisine);
  }, [paramCity, paramCuisine]);

  // Default city ONCE from authenticated user profile (never re-overrides user selection)
  useEffect(() => {
    if (user && !initializedRef.current) {
      initializedRef.current = true;
      if (!paramCity) setCity(user.profile.city);
    }
  }, [user, paramCity]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setClosedFallbackActive(false);

    const activeCity = city || user?.profile.city || "Bengaluru";

    if (!token) {
      fetchPublicCatalogPreview({
        city: activeCity,
        cuisine: cuisine || undefined,
        q: query.trim() || undefined,
        min_rating: minRating ? Number(minRating) : undefined,
        only_open: onlyOpen,
        limit: 60,
      })
        .then(async (res) => {
          if (cancelled) return;
          const noNarrowFilter = !cuisine && !query.trim() && !minRating;
          if (onlyOpen && res.restaurants.length === 0 && noNarrowFilter) {
            const allRes = await fetchPublicCatalogPreview({
              city: activeCity,
              only_open: false,
              limit: 60,
            }).catch(() => null);
            if (cancelled) return;
            if (allRes && allRes.restaurants.length > 0) {
              setItems([...allRes.restaurants].sort((a, b) => b.rating - a.rating));
              setTotal(allRes.total_restaurants);
              setClosedFallbackActive(true);
              return;
            }
          }
          const sorted = [...res.restaurants].sort(
            (a, b) =>
              Number(b.is_currently_open) - Number(a.is_currently_open) || b.rating - a.rating,
          );
          setItems(sorted);
          setTotal(res.total_restaurants);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Failed to load restaurants.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }

    fetchRestaurants(token, {
      city: activeCity,
      cuisine: cuisine || undefined,
      q: query.trim() || undefined,
      min_rating: minRating ? Number(minRating) : undefined,
      is_open: onlyOpen ? true : undefined,
      limit: 60,
    })
      .then(async (res) => {
        if (cancelled) return;

        // Off-hours smart fallback: if 0 restaurants are open right now (e.g. Bengaluru/Delhi/Pune
        // between 23:00-10:00 IST), automatically load the city's real catalog marked honestly as
        // Closed so Discover never looks broken or empty.
        const noNarrowFilter = !cuisine && !query.trim() && !minRating;
        if (onlyOpen && res.items.length === 0 && noNarrowFilter) {
          const allRes = await fetchRestaurants(token, {
            city: activeCity,
            limit: 60,
          }).catch(() => null);
          if (cancelled) return;
          if (allRes && allRes.items.length > 0) {
            const sorted = [...allRes.items].sort((a, b) => b.rating - a.rating);
            setItems(sorted);
            setTotal(allRes.total);
            setClosedFallbackActive(true);
            return;
          }
        }

        const sorted = [...res.items].sort(
          (a, b) =>
            Number(b.is_currently_open) - Number(a.is_currently_open) || b.rating - a.rating,
        );
        setItems(sorted);
        setTotal(res.total);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load restaurants.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user?.profile.city, city, cuisine, query, minRating, onlyOpen]);

  const activeCityLabel = city || user?.profile.city || "Bengaluru";
  const hasFilters = Boolean(cuisine || query.trim() || minRating || !onlyOpen);

  const resetFilters = () => {
    setCuisine("");
    setQuery("");
    setMinRating("");
    setOnlyOpen(true);
    setClosedFallbackActive(false);
  };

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
            Real-time open status, Haversine ETA, and untrusted-text screening across all 6 Indian
            cities (120 real dataset restaurants).
          </p>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--muted)] tabular-nums">
          Showing {total} restaurant{total === 1 ? "" : "s"} in {activeCityLabel}
        </span>
      </header>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[#fff8f0] px-4 py-3 text-xs text-[var(--ink)]">
          <span>
            <strong>Public preview:</strong> Browse all 120 real dataset restaurants across 6
            cities. Sign in (demo account on login page) to enforce diet/allergens and order.
          </span>
          <Link
            href="/login"
            className="shrink-0 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Log in
          </Link>
        </div>
      )}

      <>
          {/* Quick 6-city switcher pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {CITIES.map((c) => {
              const active = activeCityLabel === c;
              const isLate = LATE_NIGHT_CITIES.has(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCity(c);
                    setOnlyOpen(true);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--accent)]/50"
                  }`}
                >
                  <MapPin className={`h-3 w-3 ${active ? "text-[var(--accent)]" : "text-[var(--muted)]"}`} />
                  {c}
                  {isLate && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                      02:00
                    </span>
                  )}
                </button>
              );
            })}
          </div>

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
              aria-label="Filter by city"
              value={activeCityLabel}
              onChange={(e) => {
                setCity(e.target.value);
                setOnlyOpen(true);
              }}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by cuisine"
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
                aria-label="Minimum rating"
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
                  checked={onlyOpen && !closedFallbackActive}
                  onChange={(e) => {
                    setClosedFallbackActive(false);
                    setOnlyOpen(e.target.checked);
                  }}
                  className="accent-[var(--accent)]"
                />
                Open
              </label>
            </div>
          </section>

          {closedFallbackActive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-bold">
                    All kitchens in {activeCityLabel} are closed right now (standard hours
                    10:00–23:00 IST).
                  </p>
                  <p className="mt-0.5 text-amber-900">
                    Showing all {total} real restaurants below so you can browse menus — ordering
                    stays safely blocked until they open. Open late until 02:00 IST:
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["Mumbai", "Hyderabad", "Chennai"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCity(c);
                      setOnlyOpen(true);
                    }}
                    className="rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-bold text-amber-950 transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                  >
                    {c} · 02:00
                  </button>
                ))}
              </div>
            </div>
          )}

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
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white pb-6 text-center">
              <StateIllustration
                src="/images/states/no-results.svg"
                alt="No restaurants found"
                title="No restaurants match your filters"
                description={`Try showing closed kitchens in ${activeCityLabel} or resetting your filters.`}
              />
              <div className="flex flex-wrap justify-center gap-2 px-4">
                {onlyOpen && (
                  <button
                    type="button"
                    onClick={() => setOnlyOpen(false)}
                    className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
                  >
                    Show all {activeCityLabel} restaurants
                  </button>
                )}
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((restaurant) => (
                <RestaurantCard key={restaurant.id} restaurant={restaurant} />
              ))}
            </div>
          )}
        </>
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
