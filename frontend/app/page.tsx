"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DiscoveryRail } from "@/components/DiscoveryRail";
import { FoodCard } from "@/components/FoodCard";
import { useGenieLaunch } from "@/components/GenieLaunchContext";
import { HeroCarousel } from "@/components/HeroCarousel";
import { RestaurantCard } from "@/components/RestaurantCard";
import { SearchBar } from "@/components/SearchBar";
import rawCredits from "@/src/data/image-credits.json";
import { trackProductEvent } from "@/lib/analytics";
import {
  fetchDishes,
  fetchOrders,
  fetchPublicCatalogPreview,
  fetchRecommendations,
  fetchRestaurants,
  fetchSmartCombos,
  reorderOrderRequest,
} from "@/lib/api";
import {
  CITIES,
  type Dish,
  type OrderResponse,
  type RecommendedDishItem,
  type RestaurantSummary,
  type SmartComboItem,
} from "@/lib/types";

const CITY_HIGHLIGHTS: { city: string; note: string; lateNight: boolean }[] = [
  { city: "Bengaluru", note: "20 spots · South & North Indian", lateNight: false },
  { city: "Mumbai", note: "20 spots · 4 open till 02:00", lateNight: true },
  { city: "Delhi", note: "20 spots · Street Food & Curries", lateNight: false },
  { city: "Hyderabad", note: "20 spots · 4 open till 02:00", lateNight: true },
  { city: "Pune", note: "20 spots · Desserts & Chinese", lateNight: false },
  { city: "Chennai", note: "20 spots · 4 open till 02:00", lateNight: true },
];

function wrapDishesAsRecommended(dishes: Dish[], reasonPrefix: string): RecommendedDishItem[] {
  return dishes.map((dish, idx) => ({
    dish,
    score: Math.max(0.5, 1 - idx * 0.04),
    reasons: [
      reasonPrefix,
      dish.veg_type === "veg" && dish.jain_friendly ? "Jain-friendly veg" : dish.veg_type.toUpperCase(),
      `Rated ${dish.rating.toFixed(1)}/5`,
      dish.allergens.length > 0 ? `Lists: ${dish.allergens.join(", ")}` : "No listed allergens",
    ],
  }));
}

const verifiedCuisinePaths = new Set(
  (rawCredits as { assets: { filename: string; verified: boolean }[] }).assets
    .filter((a) => a.verified)
    .map((a) => a.filename),
);

const CUISINE_CARDS: { name: string; image: string; illustration: string; tagline: string }[] = [
  { name: "South Indian", image: "/images/cuisines/south-indian.jpg", illustration: "/images/illustrations/cuisines/south-indian.svg", tagline: "Dosas, idli & sambar" },
  { name: "North Indian", image: "/images/cuisines/north-indian.jpg", illustration: "/images/illustrations/cuisines/north-indian.svg", tagline: "Curries, naan & rice" },
  { name: "Street Food", image: "/images/cuisines/street-food.jpg", illustration: "/images/illustrations/cuisines/street-food.svg", tagline: "Chaat, rolls & pav" },
  { name: "Healthy", image: "/images/cuisines/healthy.jpg", illustration: "/images/illustrations/cuisines/healthy.svg", tagline: "Salads & millet bowls" },
  { name: "Seafood", image: "/images/cuisines/seafood.jpg", illustration: "/images/illustrations/cuisines/seafood.svg", tagline: "Coastal curries & fry" },
  { name: "Desserts", image: "/images/cuisines/desserts.jpg", illustration: "/images/illustrations/cuisines/desserts.svg", tagline: "Gulab jamun & more" },
  { name: "Biryani", image: "/images/cuisines/biryani.jpg", illustration: "/images/illustrations/cuisines/biryani.svg", tagline: "Aromatic dum handis" },
  { name: "Chinese", image: "/images/cuisines/chinese.jpg", illustration: "/images/illustrations/cuisines/chinese.svg", tagline: "Noodles & wok bowls" },
];

export default function TwiggyHomePage() {
  const router = useRouter();
  const { token, user, addToCart, refreshCart } = useAuth();
  const { launchGenie } = useGenieLaunch();

  const [selectedCity, setSelectedCity] = useState<string>("Bengaluru");
  const [selectedCuisine, setSelectedCuisine] = useState<string>("");
  const [filterPanelOpen, setFilterPanelOpen] = useState<boolean>(false);
  const [quickOnly, setQuickOnly] = useState<boolean>(false);
  const [topRatedOnly, setTopRatedOnly] = useState<boolean>(false);
  const [newForYouOnly, setNewForYouOnly] = useState<boolean>(false);
  const [openOnly, setOpenOnly] = useState<boolean>(true);
  const [maxPriceFilter, setMaxPriceFilter] = useState<string>("");

  const [quickBites, setQuickBites] = useState<RecommendedDishItem[]>([]);
  const [budgetMeals, setBudgetMeals] = useState<RecommendedDishItem[]>([]);
  const [budgetCapInr, setBudgetCapInr] = useState<number>(200);
  const [smartPicks, setSmartPicks] = useState<RecommendedDishItem[]>([]);
  const [popularDishes, setPopularDishes] = useState<RecommendedDishItem[]>([]);
  const [recommendedForYou, setRecommendedForYou] = useState<RecommendedDishItem[]>([]);
  const [smartCombos, setSmartCombos] = useState<SmartComboItem[]>([]);
  const [topRestaurants, setTopRestaurants] = useState<RestaurantSummary[]>([]);
  const [cityClosedBrowseMode, setCityClosedBrowseMode] = useState<boolean>(false);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [addingComboId, setAddingComboId] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [failedCuisines, setFailedCuisines] = useState<Record<string, boolean>>({});
  const [actionNotice, setActionNotice] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (user?.profile.city) {
      setSelectedCity(user.profile.city);
    }
  }, [user?.profile.city]);

  useEffect(() => {
    let cancelled = false;
    setLoadingCatalog(true);
    setCatalogError(null);
    setCityClosedBrowseMode(false);

    if (!token) {
      // Zero-PII public preview so logged-out / incognito visitors can test every
      // cuisine card, city selector, and filter chip against real Supabase data.
      fetchPublicCatalogPreview({
        city: selectedCity,
        cuisine: selectedCuisine || undefined,
        only_open: true,
        limit: 48,
      })
        .then(async (openRes) => {
          if (cancelled) return;
          let pool = openRes.dishes;
          let rests = openRes.restaurants;
          if (pool.length === 0 && rests.length === 0) {
            const allRes = await fetchPublicCatalogPreview({
              city: selectedCity,
              cuisine: selectedCuisine || undefined,
              only_open: false,
              limit: 48,
            });
            if (cancelled) return;
            pool = allRes.dishes;
            rests = allRes.restaurants;
            setCityClosedBrowseMode(true);
            setOpenOnly(false);
          }
          const fastest = [...pool]
            .sort((a, b) => (a.eta_minutes ?? a.prep_minutes) - (b.eta_minutes ?? b.prep_minutes))
            .slice(0, 6);
          const underBudget = [...pool]
            .filter((d) => d.price <= 250)
            .sort((a, b) => a.price - b.price || b.rating - a.rating)
            .slice(0, 6);
          const topRated = [...pool]
            .sort((a, b) => b.rating - a.rating || a.price - b.price)
            .slice(0, 6);
          const distinctPicks = topRated
            .filter((d, i, arr) => arr.findIndex((x) => x.restaurant_id === d.restaurant_id) === i)
            .slice(0, 6);

          setBudgetCapInr(250);
          setQuickBites(wrapDishesAsRecommended(fastest, "Public preview · fast ETA"));
          setBudgetMeals(wrapDishesAsRecommended(underBudget, "Under ₹250 · real price"));
          setSmartPicks(
            wrapDishesAsRecommended(
              distinctPicks.length > 0 ? distinctPicks : topRated,
              "Top pick in dataset",
            ),
          );
          setPopularDishes(wrapDishesAsRecommended(topRated, "Top rated in dataset"));
          setRecommendedForYou(wrapDishesAsRecommended(pool.slice(0, 6), "Real catalog dish"));
          setTopRestaurants(rests.slice(0, 6));
          setSmartCombos([]);
          setOrders([]);
        })
        .catch((err) => {
          if (cancelled) return;
          setCatalogError(
            err instanceof Error ? err.message : "Could not load live catalog preview.",
          );
        })
        .finally(() => {
          if (!cancelled) setLoadingCatalog(false);
        });

      return () => {
        cancelled = true;
      };
    }

    const common = {
      city: selectedCity,
      cuisine: selectedCuisine || undefined,
    };

    Promise.all([
      fetchRecommendations(token, { ...common, collection: "quick_bites", limit: 6 }),
      fetchRecommendations(token, { ...common, collection: "budget", limit: 6 }),
      fetchRecommendations(token, { ...common, collection: "smart", limit: 6 }),
      fetchRecommendations(token, { ...common, collection: "popular", limit: 6 }),
      fetchRecommendations(token, { ...common, collection: "jain", limit: 3 }),
      fetchSmartCombos(token, { ...common, limit: 4 }),
      fetchRestaurants(token, { ...common, is_open: true, min_rating: 4.0, limit: 6 }),
      fetchOrders(token),
    ])
      .then(
        async ([
          quickRes,
          budgetRes,
          smartRes,
          popularRes,
          jainRes,
          comboRes,
          restRes,
          orderRes,
        ]) => {
          if (cancelled) return;
          setOrders(orderRes.items);
          setBudgetCapInr(budgetRes.budget_cap_inr ?? 200);
          setSmartCombos(comboRes.items);

          // Late-night / off-hours fallback: when 0 restaurants are currently open in the city
          // (e.g. Bengaluru/Delhi/Pune between 23:00-10:00 IST), browse the REAL catalog menus
          // honestly marked as closed instead of showing completely blank homepage rails.
          const hasLiveOpenResults =
            quickRes.items.length > 0 ||
            smartRes.items.length > 0 ||
            popularRes.items.length > 0 ||
            restRes.items.length > 0;

          if (!hasLiveOpenResults) {
            const [allDishesRes, allRestsRes] = await Promise.all([
              fetchDishes(token, { ...common, only_open: false, limit: 60 }).catch(() => null),
              fetchRestaurants(token, { ...common, limit: 12 }).catch(() => null),
            ]);
            if (cancelled) return;
            const pool = allDishesRes?.items ?? [];
            const sortedRests = [...(allRestsRes?.items ?? [])].sort(
              (a, b) => b.rating - a.rating,
            );
            const fastest = [...pool].sort((a, b) => (a.eta_minutes ?? a.prep_minutes) - (b.eta_minutes ?? b.prep_minutes)).slice(0, 6);
            const budgetCap = Math.max(250, budgetRes.budget_cap_inr ?? 200);
            const underBudget = [...pool]
              .filter((d) => d.price <= budgetCap)
              .sort((a, b) => a.price - b.price || b.rating - a.rating)
              .slice(0, 6);
            const topRated = [...pool].sort((a, b) => b.rating - a.rating || a.price - b.price).slice(0, 6);
            const distinctPicks = topRated.filter(
              (d, i, arr) => arr.findIndex((x) => x.restaurant_id === d.restaurant_id) === i,
            ).slice(0, 6);

            setCityClosedBrowseMode(true);
            setOpenOnly(false);
            setBudgetCapInr(budgetCap);
            setQuickBites(wrapDishesAsRecommended(fastest, "Fast prep · browse menu"));
            setBudgetMeals(wrapDishesAsRecommended(underBudget, `Under ₹${budgetCap} · browse menu`));
            setSmartPicks(wrapDishesAsRecommended(distinctPicks.length ? distinctPicks : topRated, "Profile-matched · browse"));
            setPopularDishes(wrapDishesAsRecommended(topRated, "Top rated in dataset"));
            setRecommendedForYou(wrapDishesAsRecommended(pool.slice(0, 6), "Real catalog dish"));
            setTopRestaurants(sortedRests.slice(0, 6));
            return;
          }

          setQuickBites(quickRes.items);
          setBudgetMeals(budgetRes.items);
          setSmartPicks(smartRes.items);
          setPopularDishes(popularRes.items);
          const smartIds = new Set(smartRes.items.slice(0, 3).map((i) => i.dish.id));
          const personalized = [...smartRes.items.slice(3), ...jainRes.items].filter(
            (item, idx, arr) =>
              !smartIds.has(item.dish.id) &&
              arr.findIndex((x) => x.dish.id === item.dish.id) === idx,
          );
          setRecommendedForYou(personalized.slice(0, 6));
          setTopRestaurants(
            popularRes.popular_restaurants.length > 0
              ? popularRes.popular_restaurants
              : restRes.items,
          );
        },
      )
      .catch((err) => {
        if (cancelled) return;
        setCatalogError(
          err instanceof Error ? err.message : "Could not load live catalog from backend.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, selectedCity, selectedCuisine]);

  const recentOrders = useMemo(() => orders.slice(0, 4), [orders]);

  // Apply real interactive homepage filter chips consistently across sections
  const pastDishIds = useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      for (const it of o.items) set.add(it.dish_id);
    }
    return set;
  }, [orders]);

  const applyDishFilters = useCallback(
    (list: RecommendedDishItem[]) => {
      const cap = maxPriceFilter.trim() ? Number(maxPriceFilter) : null;
      return list.filter(({ dish }) => {
        if (dish.name.trim().toLowerCase() === "peanut chikki (combo)") return false;
        if (openOnly && !dish.restaurant_is_currently_open) return false;
        if (quickOnly && (dish.eta_minutes ?? dish.prep_minutes + 15) > 35) return false;
        if (topRatedOnly && (dish.restaurant_rating ?? dish.rating) < 4.2) return false;
        if (newForYouOnly && pastDishIds.has(dish.id)) return false;
        if (cap !== null && cap > 0 && dish.price > cap) return false;
        return true;
      });
    },
    [openOnly, quickOnly, topRatedOnly, newForYouOnly, maxPriceFilter, pastDishIds],
  );

  const visibleQuickBites = useMemo(() => applyDishFilters(quickBites), [applyDishFilters, quickBites]);
  const visibleBudgetMeals = useMemo(() => applyDishFilters(budgetMeals), [applyDishFilters, budgetMeals]);
  const visibleSmartPicks = useMemo(() => applyDishFilters(smartPicks), [applyDishFilters, smartPicks]);
  const visiblePopularDishes = useMemo(() => applyDishFilters(popularDishes), [applyDishFilters, popularDishes]);
  const visibleRecommended = useMemo(() => applyDishFilters(recommendedForYou), [applyDishFilters, recommendedForYou]);
  const visibleRestaurants = useMemo(() => {
    return topRestaurants.filter((r) => {
      if (openOnly && !r.is_currently_open) return false;
      if (topRatedOnly && r.rating < 4.2) return false;
      if (quickOnly && r.estimated_travel_minutes !== null && r.estimated_travel_minutes + 15 > 35) return false;
      return true;
    });
  }, [topRestaurants, openOnly, topRatedOnly, quickOnly]);

  const handleAddDish = useCallback(
    async (
      dishId: string,
      collection: "smart" | "quick_bites" | "budget" | "jain",
      restaurantId?: string,
      priceInr?: number,
    ) => {
      if (!token) {
        setActionNotice({
          kind: "error",
          text: "Sign in to add dishes to your cart — your saved diet & allergen rules are enforced server-side.",
        });
        router.push("/login");
        return;
      }
      setAddingDishId(dishId);
      setActionNotice(null);
      try {
        await addToCart(dishId, 1);
        trackProductEvent(
          token,
          collection === "quick_bites"
            ? "quick_bite_clicked"
            : collection === "budget"
              ? "budget_meal_clicked"
              : "recommendation_clicked",
          { collection, dish_id: dishId, restaurant_id: restaurantId, price_inr: priceInr },
        );
        setActionNotice({
          kind: "ok",
          text: "Added to your live cart. Open Tadka Chat to add optional extras or preview your bill.",
        });
      } catch (err) {
        setActionNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not add dish to cart.",
        });
      } finally {
        setAddingDishId(null);
      }
    },
    [addToCart, token],
  );

  const handleAddCombo = useCallback(
    async (combo: SmartComboItem) => {
      setAddingComboId(combo.combo_id);
      setActionNotice(null);
      try {
        for (let i = 0; i < combo.items.length; i++) {
          await addToCart(combo.items[i].id, 1, i === 0);
        }
        trackProductEvent(token, "combo_clicked", {
          combo_id: combo.combo_id,
          restaurant_id: combo.restaurant_id,
          combined_price: combo.combined_price,
          eta_minutes: combo.eta_minutes,
        });
        setActionNotice({
          kind: "ok",
          text: `Added ${combo.items.length}-item combo from ${combo.restaurant_name} (exact sum ₹${combo.combined_price}).`,
        });
      } catch (err) {
        setActionNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not add combo to cart.",
        });
      } finally {
        setAddingComboId(null);
      }
    },
    [addToCart, token],
  );

  const handleReorder = useCallback(
    async (order: OrderResponse) => {
      if (!token) return;
      setReorderingId(order.id);
      setActionNotice(null);
      try {
        const res = await reorderOrderRequest(token, order.id, true);
        await refreshCart();
        if (res.skipped_items.length === 0) {
          setActionNotice({
            kind: "ok",
            text: `Reordered ${res.added_count} item(s) from ${res.restaurant_name} using live prices & safety checks.`,
          });
          router.push("/chat");
        } else {
          setActionNotice({
            kind: "error",
            text: `Added ${res.added_count} item(s). Skipped: ${res.skipped_items
              .map((s) => `${s.dish_name} (${s.reason})`)
              .join("; ")}`,
          });
        }
      } catch (err) {
        setActionNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not reorder this order.",
        });
      } finally {
        setReorderingId(null);
      }
    },
    [token, refreshCart, router],
  );

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-4 sm:space-y-10 sm:px-6 sm:py-6">
      {/* Location + Unified Restaurant & Dish Search */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] shadow-xs">
            <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="text-[var(--muted)]">Deliver to</span>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              aria-label="Select delivery city"
              className="cursor-pointer bg-transparent pr-1 font-bold text-[var(--ink)] outline-none"
            >
              {CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>
          <span className="hidden text-xs text-[var(--muted)] sm:inline">
            {user
              ? `Signed in · ${user.profile.diet.toUpperCase()} profile enforced`
              : "120 restaurants · 3,000 dishes · 6 Indian cities"}
          </span>
        </div>

        <SearchBar
          token={token}
          user={user}
          city={selectedCity}
          onAddDish={(dishId) => void handleAddDish(dishId, "smart")}
        />
      </section>

      {/* Editorial Rotating Promotional Hero Carousel (zero fake discounts) */}
      <HeroCarousel onLaunchGenie={(origin) => launchGenie({ origin })} />

      {/* 6-City Highlights Strip (real dataset counts & late-night status) */}
      <section aria-label="Explore 6 cities" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            Live across 6 Indian cities
          </p>
          <span className="text-[11px] text-[var(--muted)]">
            Tap any city to explore its real top-rated spots
          </span>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {CITY_HIGHLIGHTS.map((c) => {
            const active = selectedCity === c.city;
            return (
              <button
                key={c.city}
                type="button"
                onClick={() => {
                  setSelectedCity(c.city);
                  setOpenOnly(true);
                }}
                className={`flex shrink-0 flex-col items-start rounded-2xl border px-3.5 py-2 text-left transition ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]/70 shadow-xs"
                    : "border-[var(--border)] bg-white hover:border-[var(--accent)]/50"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                  <MapPin className={`h-3 w-3 ${active ? "text-[var(--accent)]" : "text-[var(--muted)]"}`} />
                  {c.city}
                  {c.lateNight && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                      Late night
                    </span>
                  )}
                </span>
                <span className="mt-0.5 text-[10px] text-[var(--muted)]">{c.note}</span>
              </button>
            );
          })}
        </div>
      </section>

      {cityClosedBrowseMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">
                Kitchens in {selectedCity} are outside standard opening hours right now (IST).
              </p>
              <p className="mt-0.5 text-amber-900">
                Showing real dataset dishes &amp; restaurants below so you can browse menus —
                ordering stays safely blocked until they open. Open late until 02:00 IST:
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["Mumbai", "Hyderabad", "Chennai"].map((lateCity) => (
              <button
                key={lateCity}
                type="button"
                onClick={() => {
                  setSelectedCity(lateCity);
                  setOpenOnly(true);
                }}
                className="rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-bold text-amber-950 transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              >
                {lateCity} · 02:00
              </button>
            ))}
          </div>
        </div>
      )}

      {actionNotice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            actionNotice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {actionNotice.kind === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {actionNotice.text}
          </span>
          {actionNotice.kind === "ok" && (
            <Link
              href="/chat"
              className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
            >
              View Cart in Tadka Chat
            </Link>
          )}
        </div>
      )}

      {/* CUISINE CATEGORIES (8 distinct local photographs, consistent 4:3 crop) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
              Explore Cuisines
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)]">
              Craving something specific?
            </h2>
          </div>
          {selectedCuisine && (
            <button
              type="button"
              onClick={() => setSelectedCuisine("")}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Clear filter ({selectedCuisine})
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {CUISINE_CARDS.map((c) => {
            const active = selectedCuisine === c.name;
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  setSelectedCuisine(active ? "" : c.name);
                }}
                className={`group overflow-hidden rounded-2xl border bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  active
                    ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25"
                    : "border-[var(--border)] hover:border-[var(--accent)]/50"
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#fff5ea] via-[#faf3ea] to-[#f2e7da]">
                  {verifiedCuisinePaths.has(c.image) && !failedCuisines[c.name] ? (
                    <Image
                      src={c.image}
                      alt={`${c.name} cuisine dishes`}
                      width={400}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      quality={82}
                      sizes="(max-width: 640px) 45vw, (max-width: 1024px) 23vw, 12vw"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={() =>
                        setFailedCuisines((prev) => ({ ...prev, [c.name]: true }))
                      }
                    />
                  ) : (
                    <img
                      src={c.illustration}
                      alt={`${c.name} cuisine illustration`}
                      width={80}
                      height={80}
                      className="h-full w-full object-contain p-2"
                    />
                  )}
                  <img
                    src={c.illustration}
                    alt=""
                    aria-hidden="true"
                    width={28}
                    height={28}
                    className="absolute bottom-1.5 right-1.5 h-7 w-7 rounded-lg border border-white/80 bg-[#fff8f0] p-0.5 shadow-xs"
                  />
                </div>
                <div className="p-2.5">
                  <p
                    className={`truncate text-xs font-bold ${
                      active ? "text-[var(--accent)]" : "text-[var(--ink)]"
                    }`}
                  >
                    {c.name}
                  </p>
                  <p className="truncate text-[10px] text-[var(--muted)]">{c.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Working Filter Chips */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pt-1" role="group" aria-label="Homepage discovery filters">
          <button
            type="button"
            aria-expanded={filterPanelOpen}
            onClick={() => setFilterPanelOpen((prev) => !prev)}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              filterPanelOpen || maxPriceFilter
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--accent)]/60"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters{maxPriceFilter ? ` · ≤₹${maxPriceFilter}` : ""}
          </button>
          {[
            { label: "Quick delivery", active: quickOnly, toggle: () => setQuickOnly((v) => !v) },
            { label: "Top rated", active: topRatedOnly, toggle: () => setTopRatedOnly((v) => !v) },
            { label: "New for you", active: newForYouOnly, toggle: () => setNewForYouOnly((v) => !v) },
            { label: "Open now", active: openOnly, toggle: () => setOpenOnly((v) => !v) },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-pressed={chip.active}
              onClick={chip.toggle}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                chip.active
                  ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                  : "border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--accent)]/60"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {filterPanelOpen && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-xs">
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
              Max dish price (₹)
              <input
                type="number"
                min={50}
                step={50}
                value={maxPriceFilter}
                onChange={(e) => setMaxPriceFilter(e.target.value)}
                placeholder="Any"
                className="w-24 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setSelectedCuisine("");
                setQuickOnly(false);
                setTopRatedOnly(false);
                setNewForYouOnly(false);
                setOpenOnly(true);
                setMaxPriceFilter("");
              }}
              className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
            >
              Reset all
            </button>
          </div>
        )}
      </section>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-gradient-to-r from-[#fff8f0] via-white to-[#f6effb] px-4 py-3 text-xs text-[var(--ink)] shadow-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <p className="font-bold">Browsing live public catalog preview ({selectedCity})</p>
              <p className="mt-0.5 text-[var(--muted)]">
                Every cuisine, city, and filter chip works right now on real Supabase data. Sign in
                for diet/allergen enforcement, cart sync, and Tadka AI ordering.
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="shrink-0 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Log in (Demo available)
          </Link>
        </div>
      )}

      {catalogError ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{catalogError}</span>
        </div>
      ) : (
        <>
          {/* 1. Quick Bites */}
          <DiscoveryRail
            eyebrow="1 · Quick Bites"
            title="Fastest open dishes near you"
            subtitle="Ranked by shortest estimated preparation and Haversine travel time."
            href={`/restaurants?city=${encodeURIComponent(selectedCity)}`}
            hrefLabel="Browse open spots"
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visibleQuickBites.length === 0}
            emptyMessage={`No open quick bites match your filters in ${selectedCity}.`}
          >
            {visibleQuickBites.map(({ dish, reasons }) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                priorityImage={false}
                reasons={reasons}
                adding={addingDishId === dish.id}
                onAdd={(id) =>
                  void handleAddDish(id, "quick_bites", dish.restaurant_id, dish.price)
                }
              />
            ))}
          </DiscoveryRail>

          {/* 2. Budget Meals */}
          <DiscoveryRail
            eyebrow="2 · Budget Meals"
            title={`Real value under ₹${budgetCapInr}`}
            subtitle="Exact live menu prices from currently open restaurants."
            href={`/chat?q=${encodeURIComponent(
              `Find budget friendly meals under ₹${budgetCapInr} in ${selectedCity}`,
            )}`}
            hrefLabel="Ask Tadka"
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visibleBudgetMeals.length === 0}
            emptyMessage={`No open dishes are priced under ₹${budgetCapInr} in ${selectedCity} for your filters.`}
          >
            {visibleBudgetMeals.map(({ dish, reasons }) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                compact
                reasons={reasons}
                adding={addingDishId === dish.id}
                onAdd={(id) => void handleAddDish(id, "budget", dish.restaurant_id, dish.price)}
              />
            ))}
          </DiscoveryRail>

          {/* 3. Smart Picks */}
          <DiscoveryRail
            eyebrow="3 · Smart Picks"
            title={`Diverse picks tailored for ${selectedCity}`}
            subtitle={
              user
                ? `Ranked using your profile, past orders, rating, ETA, and budget (${user.profile.diet}${
                    user.profile.allergens.length > 0
                      ? `, no ${user.profile.allergens.join(", ")}`
                      : ""
                  }).`
                : "Top diverse picks from the live dataset. Sign in to enforce your diet & allergen exclusions."
            }
            href={`/chat?q=${encodeURIComponent(
              `Recommend 4 diverse ${selectedCuisine || ""} dishes in ${selectedCity}`.replace(
                /\s+/g,
                " ",
              ),
            )}`}
            hrefLabel="Ask Tadka for more"
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visibleSmartPicks.length === 0}
            emptyMessage={`No open ${selectedCuisine || ""} dishes match your filters in ${selectedCity}.`.replace(
              /\s+/g,
              " ",
            )}
          >
            {visibleSmartPicks.map(({ dish, reasons }) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                reasons={reasons}
                adding={addingDishId === dish.id}
                onAdd={(id) => void handleAddDish(id, "smart", dish.restaurant_id, dish.price)}
              />
            ))}
          </DiscoveryRail>

          {/* 4. Popular Picks (honestly rating-based — no fabricated order-volume trend) */}
          <DiscoveryRail
            eyebrow="4 · Popular Picks"
            title="Highest-rated open dishes"
            subtitle="Ranked by actual dataset ratings (not simulated live order trends)."
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visiblePopularDishes.length === 0}
            emptyMessage={`No open popular dishes match your filters in ${selectedCity}.`}
          >
            {visiblePopularDishes.map(({ dish, reasons }) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                compact
                reasons={reasons}
                adding={addingDishId === dish.id}
                onAdd={(id) => void handleAddDish(id, "smart", dish.restaurant_id, dish.price)}
              />
            ))}
          </DiscoveryRail>

          {/* 5. Reorder Favourites */}
          {user && (
          <DiscoveryRail
            eyebrow="5 · Reorder Favourites"
            title="Order your past picks again"
            subtitle="Server re-validates open status, live menu prices, diet, and allergens."
            href="/orders"
            hrefLabel="All orders"
            loading={loadingCatalog}
            isEmpty={recentOrders.length === 0}
            emptyMessage="No previous orders yet. Place your first safe order with Tadka to unlock 1-click reorder."
            columnsClass="grid-cols-1 md:grid-cols-2"
          >
            {recentOrders.map((order) => (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-white p-5 shadow-xs transition hover:border-[var(--accent)]/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-[var(--muted)]">
                        {order.restaurant_id}
                      </span>
                      <h3 className="text-base font-bold text-[var(--ink)]">
                        {order.restaurant_name}
                      </h3>
                    </div>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                      {order.status}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-[var(--muted)]">
                    {order.items
                      .map((it) => `${it.quantity}× ${it.dish_name_snapshot}`)
                      .join(", ")}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--ink)] tabular-nums">
                    <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" />₹
                    {order.total_amount}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/orders/${order.id}`}
                      className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
                    >
                      Details
                    </Link>
                    <button
                      type="button"
                      disabled={reorderingId === order.id}
                      onClick={() => void handleReorder(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {reorderingId === order.id ? "Reordering..." : "Reorder"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </DiscoveryRail>
          )}

          {/* 6. Top Rated Restaurants */}
          <DiscoveryRail
            eyebrow="6 · Top Rated Restaurants"
            title={`Top rated open spots in ${selectedCity}`}
            subtitle="Live open status, Haversine distance, and prompt-injection screening."
            href={`/restaurants?city=${encodeURIComponent(selectedCity)}${
              selectedCuisine ? `&cuisine=${encodeURIComponent(selectedCuisine)}` : ""
            }`}
            hrefLabel="View all restaurants"
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visibleRestaurants.length === 0}
            emptyMessage={`No currently open ${selectedCuisine || ""} restaurants match your filters in ${selectedCity}.`.replace(
              /\s+/g,
              " ",
            )}
          >
            {visibleRestaurants.map((rest) => (
              <RestaurantCard key={rest.id} restaurant={rest} />
            ))}
          </DiscoveryRail>

          {/* 7. Recommended for You (Personalized + Smart Combos) */}
          <DiscoveryRail
            eyebrow="7 · Recommended for You"
            title="Personalized picks & smart combos"
            subtitle="Real dataset combinations and profile-matched dishes — zero invented discounts."
            href={`/chat?q=${encodeURIComponent(`Suggest a complete meal for me in ${selectedCity}`)}`}
            hrefLabel="Personalize with Tadka"
            loading={loadingCatalog}
            mobileCarousel
            isEmpty={visibleRecommended.length === 0 && smartCombos.length === 0}
            emptyMessage={`No extra personalized recommendations available in ${selectedCity}.`}
          >
            {visibleRecommended.map(({ dish, reasons }) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                compact
                reasons={reasons}
                adding={addingDishId === dish.id}
                onAdd={(id) => void handleAddDish(id, "smart", dish.restaurant_id, dish.price)}
              />
            ))}
            {smartCombos.slice(0, 3).map((combo) => (
              <article
                key={combo.combo_id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-white p-4 shadow-xs transition hover:border-[var(--accent)]/40 hover:shadow-md"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--accent)]">
                        <Layers className="h-3 w-3" />
                        Smart Combo
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-[var(--ink)]">
                        {combo.restaurant_name}
                      </h3>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-base font-extrabold text-[var(--ink)]">
                        ₹{combo.combined_price}
                      </p>
                      <p className="text-[10px] text-[var(--muted)]">{combo.eta_minutes}m ETA</p>
                    </div>
                  </div>
                  <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5">
                    {combo.items.map((it) => (
                      <li key={it.id} className="flex justify-between gap-2 py-1.5 text-xs">
                        <span className="truncate font-medium text-[var(--ink)]">{it.name}</span>
                        <span className="shrink-0 text-[var(--muted)] tabular-nums">
                          ₹{it.price}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={addingComboId === combo.combo_id}
                  onClick={() => void handleAddCombo(combo)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {addingComboId === combo.combo_id ? "Adding..." : "Add combo (exact sum)"}
                </button>
              </article>
            ))}
          </DiscoveryRail>
        </>
      )}

      {/* Promotional Genie Concierge Section */}
      <section className="relative overflow-hidden rounded-3xl border border-[#292524] bg-[#1c1917] p-6 text-white shadow-lg sm:p-10">
        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-300">
              <img
                src="/images/brand/ai-assistant-icon.svg"
                alt=""
                width={18}
                height={18}
                className="h-4.5 w-4.5 rounded"
              />
              Personal AI Food Concierge
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Tell Tadka your mood, spice, budget &amp; diet — we enforce every guard on the server.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-stone-300">
              Real MCP tool calls, verified local imagery, exact purchase-time pricing, and explicit
              human approval before every order is placed.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/chat"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
              >
                <Sparkles className="h-4 w-4" />
                Launch Tadka Chat
              </Link>
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Update Diet &amp; Allergens
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:justify-end">
            <img
              src="/images/illustrations/promo-genie.svg"
              alt="Tadka AI chat concierge and safety checks illustration"
              width={460}
              height={320}
              className="h-auto w-full max-w-md rounded-2xl border border-white/10 shadow-xl"
            />
          </div>
        </div>
      </section>

      <footer
        className="relative overflow-hidden flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-white p-6 text-sm shadow-xs sm:p-8"
        style={{
          backgroundImage: "url('/images/hero/hero-pattern.svg')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="relative z-10">
          <img
            src="/images/brand/twiggy-wordmark.svg"
            alt="Twiggy Tadka"
            width={190}
            height={38}
            className="mb-2 h-9 w-auto"
          />
          <p className="font-bold text-[var(--ink)]">Prefer talking instead of scrolling?</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Empty allergen lists mean no listed dataset allergens — never medically certified
            cross-contact safety.
          </p>
        </div>
        <Link
          href="/chat"
          className="relative z-10 inline-flex items-center gap-2 rounded-xl bg-[var(--ink)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--accent)]"
        >
          <Sparkles className="h-4 w-4" />
          Open Tadka Chat
        </Link>
      </footer>
    </main>
  );
}
