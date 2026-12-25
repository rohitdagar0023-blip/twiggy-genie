"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { fetchDishes, fetchRestaurants } from "@/lib/api";
import type { Dish, RestaurantSummary, UserMe } from "@/lib/types";

interface SearchBarProps {
  token: string | null;
  user: UserMe | null;
  city: string;
  onAddDish?: (dishId: string) => void;
}

const GUEST_SUGGESTIONS = [
  "Masala Dosa",
  "Biryani",
  "Paneer Butter Masala",
  "Jain lunch",
  "Quick snacks under ₹200",
];

/**
 * Unified restaurant & dish search bar with real debounced backend suggestions
 * and a quick dietary filter shortcut. Voice search is intentionally omitted
 * because speech recognition is not implemented.
 */
export function SearchBar({ token, user, city, onAddDish }: SearchBarProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!token || trimmed.length < 2) {
      setRestaurants([]);
      setDishes([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      Promise.all([
        fetchRestaurants(token, { city, q: trimmed, limit: 4 }),
        fetchDishes(token, { city, q: trimmed, is_open: true, limit: 5 }),
      ])
        .then(([rRes, dRes]) => {
          if (cancelled) return;
          setRestaurants(rRes.items);
          setDishes(dRes.items);
        })
        .catch(() => {
          if (!cancelled) {
            setRestaurants([]);
            setDishes([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, city, query]);

  const submitToGenie = (text: string) => {
    const cleaned = text.trim();
    setOpen(false);
    if (!cleaned) return;
    router.push(`/chat?q=${encodeURIComponent(cleaned)}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitToGenie(query);
  };

  const hasResults = restaurants.length > 0 || dishes.length > 0;

  return (
    <div ref={wrapperRef} className="relative flex flex-col gap-2 sm:flex-row sm:items-center">
      <form
        onSubmit={handleSubmit}
        role="search"
        className="flex min-h-[48px] flex-1 items-center gap-2 rounded-2xl border border-[var(--border)] bg-white px-3 shadow-xs transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15"
      >
        <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={`Search dishes or restaurants in ${city}...`}
          aria-label="Search dishes or restaurants"
          className="w-full bg-transparent text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted)] sm:text-sm"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="rounded-lg p-1 text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="submit"
          aria-label="Ask Genie"
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[var(--ink)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent)]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Ask Genie</span>
        </button>
      </form>

      <Link
        href="/onboarding"
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] shadow-xs transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span>
          {user ? `${user.profile.diet.toUpperCase()} filter` : "Dietary filters"}
        </span>
      </Link>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 max-h-[65vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-white p-3 shadow-xl">
          {!token || query.trim().length < 2 ? (
            <div className="space-y-2">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                Popular searches
              </p>
              <div className="flex flex-wrap gap-1.5 px-1">
                {GUEST_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => submitToGenie(s)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/60"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : loading ? (
            <p className="px-2 py-3 text-xs text-[var(--muted)]">Searching real menu data…</p>
          ) : !hasResults ? (
            <div className="space-y-2 px-2 py-3 text-xs text-[var(--muted)]">
              <p>No direct matches for &ldquo;{query.trim()}&rdquo; in {city}.</p>
              <button
                type="button"
                onClick={() => submitToGenie(query)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
              >
                Ask Genie to find alternatives <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {restaurants.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Restaurants
                  </p>
                  <ul className="space-y-1">
                    {restaurants.map((r) => (
                      <li key={r.id}>
                        <Link
                          href={`/restaurants/${encodeURIComponent(r.id)}`}
                          onClick={() => setOpen(false)}
                          className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition hover:bg-[var(--surface)]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Store className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                            <span className="truncate font-semibold text-[var(--ink)]">
                              {r.name}
                            </span>
                            <span className="truncate text-[var(--muted)]">· {r.cuisine}</span>
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              r.is_currently_open
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {r.is_currently_open ? "Open" : "Closed"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {dishes.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Safe Dishes
                  </p>
                  <ul className="space-y-1">
                    {dishes.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition hover:bg-[var(--surface)]"
                      >
                        <Link
                          href={`/restaurants/${encodeURIComponent(d.restaurant_id)}`}
                          onClick={() => setOpen(false)}
                          className="flex min-w-0 flex-1 items-center gap-2"
                        >
                          <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--ink)]">{d.name}</p>
                            <p className="truncate text-[11px] text-[var(--muted)]">
                              {d.restaurant_name} · ₹{d.price}
                            </p>
                          </div>
                        </Link>
                        {onAddDish && (
                          <button
                            type="button"
                            onClick={() => {
                              onAddDish(d.id);
                              setOpen(false);
                            }}
                            className="shrink-0 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent)] hover:text-white"
                          >
                            Add
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
