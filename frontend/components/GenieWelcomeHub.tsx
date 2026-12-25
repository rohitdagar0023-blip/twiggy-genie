"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Clock,
  Flame,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Wallet,
} from "lucide-react";
import { fetchOrders, fetchRecommendations } from "@/lib/api";
import type {
  Dish,
  OrderResponse,
  RecommendedDishItem,
  UserMe,
} from "@/lib/types";
import { DishImage } from "./DishImage";

const CONCIERGE_PROMPTS = [
  "Match my taste and pick 4 diverse open dishes",
  "Find something under ₹250 arriving quickly",
  "Skip the usuals and surprise me safely",
  "Show a mild high-rated meal matching my diet",
];

interface ConciergeRailProps {
  id: string;
  icon: typeof Sparkles;
  title: string;
  subtitle: string;
  items: RecommendedDishItem[];
  onAddDish?: (dishId: string) => Promise<void> | void;
  onAskDish: (dish: Dish) => void;
  addingDishId?: string | null;
}

function ConciergeDishRail({
  id,
  icon: Icon,
  title,
  subtitle,
  items,
  onAddDish,
  onAskDish,
  addingDishId,
}: ConciergeRailProps) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={id} className="space-y-2.5 text-left">
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 id={id} className="text-sm font-bold text-[var(--ink)]">
              {title}
            </h3>
            <p className="text-[11px] text-[var(--muted)]">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-1.5">
        {items.slice(0, 5).map(({ dish, reasons }) => (
          <article
            key={dish.id}
            className="group flex w-[210px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-white p-2.5 shadow-xs transition hover:border-[var(--accent)]/50 hover:shadow-md sm:w-[224px]"
          >
            <div>
              <DishImage
                dishId={dish.id}
                name={dish.name}
                cuisine={dish.cuisine}
                width={320}
                height={240}
                className="mb-2 rounded-xl"
              />
              <div className="flex items-center justify-between gap-1.5 text-[10px]">
                <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-bold uppercase text-[var(--ink)]">
                  {dish.veg_type}
                  {dish.jain_friendly ? " · Jain" : ""}
                </span>
                <span className="inline-flex items-center gap-0.5 font-bold text-amber-800 tabular-nums">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  {(dish.restaurant_rating ?? dish.rating).toFixed(1)}
                </span>
              </div>
              <h4 className="mt-1.5 line-clamp-1 text-xs font-bold text-[var(--ink)]">
                {dish.name}
              </h4>
              <p className="truncate text-[11px] text-[var(--muted)]">
                {dish.restaurant_name}
              </p>
              <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-extrabold text-[var(--ink)]">₹{dish.price}</span>
                <span className="text-[var(--muted)]">
                  {dish.eta_minutes != null ? `${dish.eta_minutes}m ETA` : `${dish.prep_minutes}m prep`}
                </span>
              </div>
              {reasons[0] && (
                <p className="mt-1.5 line-clamp-1 rounded-md bg-[var(--accent-soft)]/55 px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-text)]">
                  {reasons[0]}
                </p>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={() => onAskDish(dish)}
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              >
                Ask Genie
              </button>
              {onAddDish && (
                <button
                  type="button"
                  disabled={!dish.restaurant_is_currently_open || addingDishId === dish.id}
                  onClick={() => void onAddDish(dish.id)}
                  aria-label={`Add ${dish.name} to cart`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)] disabled:bg-stone-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

interface GenieWelcomeHubProps {
  token: string | null;
  user: UserMe | null;
  onSend: (text: string) => void;
  onAddDish?: (dishId: string) => Promise<void> | void;
  addingDishId?: string | null;
}

/**
 * First-screen food concierge hub inside /chat.
 * Displays real backend-driven personalized sections ONLY when valid user data
 * or discovery results exist — never invents fake dishes or simulated order trends.
 */
export function GenieWelcomeHub({
  token,
  user,
  onSend,
  onAddDish,
  addingDishId = null,
}: GenieWelcomeHubProps) {
  const [matchTaste, setMatchTaste] = useState<RecommendedDishItem[]>([]);
  const [similar, setSimilar] = useState<RecommendedDishItem[]>([]);
  const [trending, setTrending] = useState<RecommendedDishItem[]>([]);
  const [quickMeals, setQuickMeals] = useState<RecommendedDishItem[]>([]);
  const [budgetFinds, setBudgetFinds] = useState<RecommendedDishItem[]>([]);
  const [budgetCap, setBudgetCap] = useState<number>(200);
  const [usuals, setUsuals] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token || !user) {
      setMatchTaste([]);
      setSimilar([]);
      setTrending([]);
      setQuickMeals([]);
      setBudgetFinds([]);
      setUsuals([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const city = user.profile.city;

    Promise.all([
      fetchRecommendations(token, { collection: "smart", city, limit: 5 }).catch(() => null),
      fetchRecommendations(token, { collection: "jain", city, limit: 5 }).catch(() => null),
      fetchRecommendations(token, { collection: "popular", city, limit: 5 }).catch(() => null),
      fetchRecommendations(token, { collection: "quick_bites", city, limit: 5 }).catch(() => null),
      fetchRecommendations(token, { collection: "budget", city, limit: 5 }).catch(() => null),
      fetchOrders(token).catch(() => null),
    ])
      .then(([smartRes, jainRes, popularRes, quickRes, budgetRes, ordersRes]) => {
        if (cancelled) return;
        const smartItems = smartRes?.items ?? [];
        const smartIds = new Set(smartItems.map((i) => i.dish.id));
        const popularItems = popularRes?.items ?? [];

        setMatchTaste(smartItems);
        // "Something similar": prefer Jain/distinct curated picks not already shown in Match my taste.
        const simPool = [...(jainRes?.items ?? []), ...popularItems].filter(
          (item, idx, arr) =>
            !smartIds.has(item.dish.id) &&
            arr.findIndex((x) => x.dish.id === item.dish.id) === idx,
        );
        setSimilar(simPool.slice(0, 5));
        setTrending(popularItems);
        setQuickMeals(quickRes?.items ?? []);
        setBudgetFinds(budgetRes?.items ?? []);
        if (budgetRes?.budget_cap_inr) setBudgetCap(budgetRes.budget_cap_inr);
        setUsuals((ordersRes?.items ?? []).slice(0, 3));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user]);

  const askAboutDish = (dish: Dish) => {
    onSend(
      `Tell me more about ${dish.name} (${dish.id}) from ${dish.restaurant_name} and whether it fits my profile well.`,
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-2">
      {/* Concierge Welcome Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-gradient-to-br from-[#fff8f0] via-white to-[#f6effc] p-5 shadow-xs sm:p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5 text-left">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
              <Sparkles className="h-3 w-3" />
              Hi there!
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
              What do you feel like eating?
            </h2>
            <p className="max-w-lg text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              {user
                ? `Searching safely for ${user.profile.diet.toUpperCase()} dishes in ${user.profile.city}${
                    user.profile.allergens.length > 0
                      ? ` · blocking ${user.profile.allergens.join(", ")}`
                      : ""
                  }. Every suggestion uses real MCP tools.`
                : "Your personal AI food concierge. Sign in to unlock personalized picks, live cart sync, and safe MCP ordering."}
            </p>
          </div>
          <img
            src="/images/brand/brand-illustration.svg"
            alt="Twiggy Genie food concierge"
            width={160}
            height={114}
            className="hidden h-auto w-36 shrink-0 rounded-2xl border border-[var(--border)] bg-white shadow-xs sm:block"
          />
        </div>

        {/* Suggested Prompts */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {CONCIERGE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSend(prompt)}
              className="rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/70 hover:text-[var(--accent-text)]"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Signed-out honest prompt (never shows invented personalized data) */}
      {!user ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white p-5 text-center">
          <p className="text-sm font-bold text-[var(--ink)]">
            Sign in for personalized concierge picks
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Once authenticated, Genie displays real sections for Match my taste, Your usuals,
            Something similar, Trending near you, Quick meals, and Budget finds.
          </p>
          <div className="mt-3.5 flex justify-center gap-2">
            <Link
              href="/login"
              className="inline-flex min-h-[38px] items-center rounded-xl bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-[38px] items-center rounded-xl border border-[var(--border)] bg-white px-4 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
            >
              Sign up
            </Link>
          </div>
        </div>
      ) : loading ? (
        <div className="space-y-4">
          {[1, 2].map((r) => (
            <div key={r} className="space-y-2">
              <div className="h-4 w-36 animate-pulse rounded bg-[#efe4d7]" />
              <div className="flex gap-2.5 overflow-hidden">
                {[1, 2, 3].map((c) => (
                  <div
                    key={c}
                    className="h-52 w-[210px] shrink-0 animate-pulse rounded-2xl border border-[var(--border)] bg-white/80"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6 pb-2">
          {/* 1. Match my taste */}
          <ConciergeDishRail
            id="hub-match-taste"
            icon={Sparkles}
            title="Match my taste"
            subtitle="Ranked for your saved diet, allergens, city, rating & budget"
            items={matchTaste}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />

          {/* 2. Your usuals (ONLY shown when actual previous orders exist) */}
          {usuals.length > 0 && (
            <section aria-labelledby="hub-usuals" className="space-y-2.5 text-left">
              <div className="flex items-center gap-2 px-0.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <RotateCcw className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h3 id="hub-usuals" className="text-sm font-bold text-[var(--ink)]">
                    Your usuals
                  </h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    From your actual previous orders
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {usuals.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-white p-3 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[var(--ink)]">
                          {order.restaurant_name}
                        </p>
                        <span className="shrink-0 text-xs font-extrabold text-[var(--ink)] tabular-nums">
                          ₹{order.total_amount}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] text-[var(--muted)]">
                        {order.items
                          .map((i) => `${i.quantity}× ${i.dish_name_snapshot}`)
                          .join(", ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSend(
                          `Reorder my previous items from ${order.restaurant_name} (${order.restaurant_id}) using live menu prices: ${order.items
                            .map((i) => `${i.quantity}x ${i.dish_name_snapshot} (${i.dish_id})`)
                            .join(", ")}`,
                        )
                      }
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent)] hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Ask Genie to reorder
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Something similar */}
          <ConciergeDishRail
            id="hub-similar"
            icon={Shuffle}
            title="Something similar"
            subtitle="Related profile-safe alternatives worth exploring"
            items={similar}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />

          {/* 4. Trending near you (honest rating-based disclosure) */}
          <ConciergeDishRail
            id="hub-trending"
            icon={Flame}
            title="Trending near you"
            subtitle="Highest-rated open dishes right now (no simulated order trends)"
            items={trending}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />

          {/* 5. Quick meals */}
          <ConciergeDishRail
            id="hub-quick"
            icon={Clock}
            title="Quick meals"
            subtitle="Shortest real prep + Haversine travel ETA"
            items={quickMeals}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />

          {/* 6. Budget finds */}
          <ConciergeDishRail
            id="hub-budget"
            icon={Wallet}
            title="Budget finds"
            subtitle={`Real live menu prices under ₹${budgetCap}`}
            items={budgetFinds}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />
        </div>
      )}
    </div>
  );
}
