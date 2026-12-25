"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart, X } from "lucide-react";
import { fetchDishes } from "@/lib/api";
import type { Dish } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { FoodCard } from "./FoodCard";
import { StateIllustration } from "./StateIllustration";

const FAV_STORAGE_KEY = "twiggy_favorite_dishes";

function readFavIds(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface FavouritesDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function FavouritesDrawer({ open, onClose }: FavouritesDrawerProps) {
  const { token, user, addToCart } = useAuth();
  const [favIds, setFavIds] = useState<string[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ids = readFavIds();
    setFavIds(ids);
    if (!token || ids.length === 0) {
      setDishes([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchDishes(token, { limit: 100 })
      .then((res) => {
        if (cancelled) return;
        const set = new Set(ids);
        setDishes(res.items.filter((d) => set.has(d.id)));
      })
      .catch(() => {
        if (!cancelled) setDishes([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, token]);

  if (!open) return null;

  const removeFav = (dishId: string) => {
    const next = favIds.filter((id) => id !== dishId);
    setFavIds(next);
    setDishes((prev) => prev.filter((d) => d.id !== dishId));
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved favourite dishes"
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex-1" onClick={onClose} />
      <aside className="flex h-full w-full max-w-md flex-col bg-[var(--bg)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 fill-[var(--accent)] text-[var(--accent)]" />
            <h2 className="text-sm font-bold text-[var(--ink)]">
              Saved Favourites ({favIds.length})
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close favourites"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {!user ? (
            <StateIllustration
              compact
              src="/images/states/empty-cart.svg"
              alt="Sign in to view favourites"
              title="Log in to see your favourites"
              description="Saved dishes are validated against your active dietary and allergen profile."
              action={
                <Link
                  href="/login"
                  onClick={onClose}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Log in
                </Link>
              }
            />
          ) : loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-48 animate-pulse rounded-2xl bg-white/80" />
              ))}
            </div>
          ) : dishes.length === 0 ? (
            <StateIllustration
              compact
              src="/images/states/no-results.svg"
              alt="No saved favourites yet"
              title="No favourites saved yet"
              description="Tap the heart icon on any dish card to bookmark it for quick reordering."
              action={
                <Link
                  href="/restaurants"
                  onClick={onClose}
                  className="rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)]"
                >
                  Explore dishes
                </Link>
              }
            />
          ) : (
            dishes.map((dish) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                compact
                isFavorite
                onToggleFavorite={() => removeFav(dish.id)}
                onAdd={(id) => void addToCart(id, 1)}
              />
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
