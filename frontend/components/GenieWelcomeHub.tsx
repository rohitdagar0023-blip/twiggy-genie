"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Clock,
  CloudSun,
  Flame,
  HeartHandshake,
  Leaf,
  Moon,
  Plus,
  RotateCcw,
  Salad,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Star,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import { fetchOrders, fetchRecommendations } from "@/lib/api";
import { fetchWeatherFoodMood, type WeatherFoodMood } from "@/lib/weather";
import type {
  Dish,
  OrderResponse,
  RecommendedDishItem,
  UserMe,
} from "@/lib/types";
import { DishImage } from "./DishImage";

const STARTER_IDEA_CARDS = [
  {
    icon: Sparkles,
    title: "I'm hungry but can't decide.",
    tag: "Match my taste",
    prompt: "I'm hungry but can't decide. Help me narrow down a few open dishes matching my profile.",
  },
  {
    icon: Flame,
    title: "Bhai ₹250 ke andar spicy meal dikha.",
    tag: "Hinglish",
    prompt: "Bhai ₹250 ke andar koi spicy open meal dikha jo meri diet aur allergens ke hisaab se safe ho.",
  },
  {
    icon: Wallet,
    title: "Find something delicious under ₹200.",
    tag: "Budget friendly",
    prompt: "Find something delicious under ₹200 from open restaurants near me.",
  },
  {
    icon: Leaf,
    title: "Find a Jain-friendly meal.",
    tag: "Jain safe",
    prompt: "Find a Jain-friendly open meal near me matching my allergens and budget.",
  },
  {
    icon: Salad,
    title: "Something healthy but satisfying.",
    tag: "Balanced pick",
    prompt: "Suggest something healthy but satisfying from open restaurants near me.",
  },
  {
    icon: Shuffle,
    title: "Surprise me with something new.",
    tag: "Explore",
    prompt: "Surprise me with something new and different from open restaurants matching my profile.",
  },
];

function getIstMealMood(): { badge: string; prompt: string } {
  const hourStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  const hour = Number.parseInt(hourStr, 10);
  if (hour >= 5 && hour < 11) {
    return {
      badge: "Morning breakfast · IST",
      prompt: "Suggest quick breakfast dishes open right now near me matching my profile.",
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      badge: "Lunch rush · IST",
      prompt: "Suggest a filling lunch with a fast ETA from open restaurants near me.",
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      badge: "Evening snacks · IST",
      prompt: "Suggest quick evening snacks under ₹200 from open restaurants near me.",
    };
  }
  if (hour >= 19 && hour < 23) {
    return {
      badge: "Dinner cravings · IST",
      prompt: "Suggest top-rated dinner picks open right now near me matching my profile.",
    };
  }
  return {
    badge: "Late-night kitchens · IST",
    prompt: "Check which restaurants are currently open right now for late-night food near me.",
  };
}

const CRAVING_CHIPS = [
  { label: "Comfort Food", icon: HeartHandshake, prompt: "Find comforting, highly rated open dishes near me." },
  { label: "Something Spicy", icon: Flame, prompt: "Show spicy open dishes (spice level 4 or 5) matching my profile." },
  { label: "Quick Bites", icon: Zap, prompt: "Find quick open bites with the shortest ETA near me." },
  { label: "Budget Friendly", icon: Wallet, prompt: "Find the best value open dishes under ₹200 near me." },
  { label: "Sweet Treats", icon: Sparkles, prompt: "Show open dessert and sweet treat options near me." },
  { label: "High Rated", icon: Star, prompt: "Show the highest-rated open dishes matching my profile." },
  { label: "Vegetarian Favourites", icon: Leaf, prompt: "Show top vegetarian open dishes matching my profile." },
  { label: "Late Night Cravings", icon: Moon, prompt: "Check which restaurants are currently open right now for late-night food near me." },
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
  const visibleItems = items.filter(
    ({ dish }) => dish.name.trim().toLowerCase() !== "peanut chikki (combo)",
  );
  if (visibleItems.length === 0) return null;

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
        {visibleItems.slice(0, 5).map(({ dish, reasons }) => (
          <article
            key={dish.id}
            className="group flex w-[212px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-white p-2.5 shadow-xs transition hover:border-[var(--accent)]/50 hover:shadow-md sm:w-[228px]"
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
                  Why: {reasons[0]}
                </p>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={() => onAskDish(dish)}
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              >
                Ask Tadka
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
 * Twiggy Genie's signature food-concierge welcome screen.
 * Grounded strictly in real backend recommendations and order history —
 * never invents dishes, ratings, prices, discounts, or allergen safety claims.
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
  const [istMood, setIstMood] = useState<{ badge: string; prompt: string } | null>(null);
  const [weatherMood, setWeatherMood] = useState<WeatherFoodMood | null>(null);

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || null;

  useEffect(() => {
    setIstMood(getIstMealMood());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const city = user?.profile.city ?? "Bengaluru";
    void fetchWeatherFoodMood(city, controller.signal).then((mood) => {
      if (!controller.signal.aborted) setWeatherMood(mood);
    });
    return () => controller.abort();
  }, [user?.profile.city]);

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
    <div className="mx-auto w-full max-w-3xl space-y-6 pb-3 pt-1">
      {/* Warm Editorial Concierge Welcome */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-gradient-to-br from-[#fff8f0] via-white to-[#f6effb] p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                <Utensils className="h-3 w-3" />
                {firstName ? `Welcome back, ${firstName}` : "Twiggy Tadka"}
              </span>
              {istMood && (
                <button
                  type="button"
                  onClick={() => onSend(istMood.prompt)}
                  className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800 transition hover:border-purple-300 hover:bg-purple-100"
                >
                  <Clock className="h-3 w-3" />
                  {istMood.badge}
                </button>
              )}
              {weatherMood && (
                <button
                  type="button"
                  onClick={() => onSend(weatherMood.prompt)}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900 transition hover:border-sky-300 hover:bg-sky-100"
                >
                  <CloudSun className="h-3 w-3" />
                  {weatherMood.badge}
                </button>
              )}
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
              Hey! What are we craving today?
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-[var(--muted)]">
              Something comforting, something spicy, or maybe something completely unexpected?
            </p>

            {/* Saved Food Preferences Strip (only when authenticated) */}
            {user && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <ShieldCheck className="h-3 w-3" />
                  {user.profile.diet.toUpperCase()}
                </span>
                <span className="rounded-full border border-[var(--border)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)]">
                  {user.profile.city}
                </span>
                {user.profile.default_budget !== null && (
                  <span className="rounded-full border border-[var(--border)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)] tabular-nums">
                    Budget ₹{user.profile.default_budget}
                  </span>
                )}
                {user.profile.allergens.length > 0 && (
                  <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[11px] font-medium text-orange-900">
                    No {user.profile.allergens.join(", ")}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="genie-breath relative hidden shrink-0 sm:block">
            <img
              src="/images/brand/genie-avatar.svg"
              alt="Tadka food concierge"
              width={84}
              height={84}
              className="h-20 w-20 rounded-full border-4 border-white shadow-md"
            />
          </div>
        </div>
      </section>

      {/* Proactive Preference Memory from Past Orders (G2) */}
      {user && usuals.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[#fffaf3] px-4 py-3 text-left shadow-xs">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <RotateCcw className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--ink)]">
                Want your usual from {usuals[0].restaurant_name}?
              </p>
              <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--muted)]">
                {usuals[0].items
                  .map((i) => `${i.quantity}× ${i.dish_name_snapshot}`)
                  .join(", ")}{" "}
                · re-checked against live prices &amp; safety guards
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onSend(
                `Reorder my usual from ${usuals[0].restaurant_name} (${usuals[0].restaurant_id}) using live menu prices: ${usuals[0].items
                  .map((i) => `${i.quantity}x ${i.dish_name_snapshot} (${i.dish_id})`)
                  .join(", ")}`,
              )
            }
            className="shrink-0 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Reorder usual
          </button>
        </section>
      )}

      {/* Section 1: A few ideas to get us started (6 cards) */}
      <section aria-labelledby="genie-ideas-heading" className="space-y-3 text-left">
        <div className="px-0.5">
          <h3 id="genie-ideas-heading" className="text-sm font-bold text-[var(--ink)]">
            A few ideas to get us started
          </h3>
          <p className="text-[11px] text-[var(--muted)]">
            Tap any idea — Tadka searches live open menus matching your profile.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {STARTER_IDEA_CARDS.map(({ icon: Icon, title, tag, prompt }) => (
            <button
              key={title}
              type="button"
              onClick={() => onSend(prompt)}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-white p-3.5 text-left transition hover:border-[var(--accent)]/60 hover:bg-[#fffaf5] hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] transition group-hover:bg-[var(--accent)] group-hover:text-white">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted)]">
                  {tag}
                </span>
              </div>
              <p className="mt-2.5 text-xs font-semibold leading-snug text-[var(--ink)]">
                &ldquo;{title}&rdquo;
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Section 2: Explore your cravings (8 clickable chips) */}
      <section aria-labelledby="genie-cravings-heading" className="space-y-2.5 text-left">
        <h3 id="genie-cravings-heading" className="px-0.5 text-sm font-bold text-[var(--ink)]">
          Explore your cravings
        </h3>
        <div className="flex flex-wrap gap-2">
          {CRAVING_CHIPS.map(({ label, icon: Icon, prompt }) => (
            <button
              key={label}
              type="button"
              onClick={() => onSend(prompt)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/70 hover:text-[var(--accent-text)]"
            >
              <Icon className="h-3.5 w-3.5 text-[var(--accent)]" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Real-data personalized rails (ONLY shown when authenticated with real backend results) */}
      {!user ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white/90 p-5 text-center">
          <p className="text-sm font-bold text-[var(--ink)]">
            Sign in for live personalized recommendations
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Tadka keeps all dietary &amp; allergen rules enforced on the server and shows your real
            previous orders, cart, and budget picks once signed in.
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
                    className="h-52 w-[212px] shrink-0 animate-pulse rounded-2xl border border-[var(--border)] bg-white/80"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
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
                      Ask Tadka to reorder
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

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

          <ConciergeDishRail
            id="hub-trending"
            icon={Flame}
            title="Popular picks near you"
            subtitle="Highest-rated open dishes right now (no simulated order trends)"
            items={trending}
            onAddDish={onAddDish}
            onAskDish={askAboutDish}
            addingDishId={addingDishId}
          />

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
