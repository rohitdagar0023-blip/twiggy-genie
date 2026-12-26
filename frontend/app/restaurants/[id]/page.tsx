"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Clock,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { FoodCard } from "@/components/FoodCard";
import { RestaurantImage } from "@/components/RestaurantImage";
import { DishCardSkeleton } from "@/components/Skeletons";
import { StateIllustration } from "@/components/StateIllustration";
import { fetchRestaurantMenu } from "@/lib/api";
import rawCredits from "@/src/data/image-credits.json";
import { getRestaurantImage } from "@/src/lib/getRestaurantImage";
import type { Dish, RestaurantMenuResponse } from "@/lib/types";

interface CreditEntry {
  filename: string;
  verified: boolean;
}

const verifiedPaths = new Set(
  (rawCredits as { assets: CreditEntry[] }).assets
    .filter((a) => a.verified)
    .map((a) => a.filename),
);

type MenuCategoryFilter = "all" | "combos" | "veg" | "jain" | "egg" | "nonveg";

const CATEGORY_TABS: { key: MenuCategoryFilter; label: string }[] = [
  { key: "all", label: "All dishes" },
  { key: "veg", label: "Vegetarian" },
  { key: "jain", label: "Jain-friendly" },
  { key: "egg", label: "Eggetarian" },
  { key: "nonveg", label: "Non-Veg" },
  { key: "combos", label: "Combos" },
];

const COMBO_RE = /\(\s*combo\s*\)\s*$/i;

function groupDishesByCategory(dishes: Dish[]): { heading: string; items: Dish[] }[] {
  const combos: Dish[] = [];
  const veg: Dish[] = [];
  const egg: Dish[] = [];
  const nonveg: Dish[] = [];

  for (const d of dishes) {
    if (COMBO_RE.test(d.name)) combos.push(d);
    else if (d.veg_type === "veg") veg.push(d);
    else if (d.veg_type === "egg") egg.push(d);
    else nonveg.push(d);
  }

  return [
    { heading: "Vegetarian", items: veg },
    { heading: "Eggetarian", items: egg },
    { heading: "Non-Veg", items: nonveg },
    { heading: "Combos (Representative main-dish photos)", items: combos },
  ].filter((g) => g.items.length > 0);
}

export default function RestaurantMenuPage() {
  const params = useParams<{ id: string }>();
  const restaurantId = params?.id ?? "";
  const { token, user, addToCart, cartError, clearCartError } = useAuth();

  const [menu, setMenu] = useState<RestaurantMenuResponse | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<MenuCategoryFilter>("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxSpice, setMaxSpice] = useState("");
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
      jain_friendly: category === "jain" ? true : undefined,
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
  }, [token, restaurantId, search, maxPrice, maxSpice, category]);

  const heroImage = useMemo(() => {
    if (!menu) return null;
    return getRestaurantImage({
      restaurantId: menu.restaurant.id,
      name: menu.restaurant.name,
      cuisine: menu.restaurant.cuisine,
      availableFiles: verifiedPaths,
    });
  }, [menu]);

  const filteredDishes = useMemo(() => {
    if (!menu) return [];
    const base = menu.dishes.filter(
      (d) => d.name.trim().toLowerCase() !== "peanut chikki (combo)",
    );
    if (category === "combos") return base.filter((d) => COMBO_RE.test(d.name));
    if (category === "veg") return base.filter((d) => d.veg_type === "veg");
    if (category === "egg") return base.filter((d) => d.veg_type === "egg");
    if (category === "nonveg") return base.filter((d) => d.veg_type === "nonveg");
    if (category === "jain") return base.filter((d) => d.jain_friendly && d.veg_type === "veg");
    return base;
  }, [menu, category]);

  const grouped = useMemo(
    () =>
      category === "all"
        ? groupDishesByCategory(filteredDishes)
        : [{ heading: CATEGORY_TABS.find((t) => t.key === category)?.label ?? "Menu", items: filteredDishes }],
    [filteredDishes, category],
  );

  const handleAdd = async (dishId: string) => {
    if (!menu?.restaurant.is_currently_open) return;
    setAddingId(dishId);
    setAddedBanner(null);
    clearCartError();
    try {
      await addToCart(dishId, 1);
      setAddedBanner("Added dish to your cart.");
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
          <p className="mt-2 text-xs text-[var(--muted)]">
            Every menu enforces your saved diet and allergen exclusions server-side. You can sign
            in with the 1-click demo account on the login page.
          </p>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Log in (Demo available)
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--accent)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to restaurants
      </Link>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70">
          <StateIllustration
            compact
            src="/images/states/network-error.svg"
            alt="Network error"
            title="Couldn't load restaurant menu"
            description={error}
          />
        </div>
      )}

      {/* Premium Restaurant Hero Section (getRestaurantImage cuisine photo, never fake interior/logo) */}
      {menu && (
        <section className="overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[#1c1917] shadow-lg">
          <div className="relative min-h-[280px] w-full sm:min-h-[340px]">
            <div className="absolute inset-0">
              <RestaurantImage
                restaurantId={menu.restaurant.id}
                name={menu.restaurant.name}
                cuisine={menu.restaurant.cuisine}
                fill
                priority
                sizes="(max-width: 768px) 100vw, (max-width: 1280px) 96vw, 1280px"
              />
            </div>

            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#1c1917]/92 via-[#1c1917]/75 to-[#1c1917]/30"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#1c1917]/85 via-transparent to-[#1c1917]/35"
            />

            <div className="relative z-10 flex min-h-[280px] flex-col justify-between gap-6 p-6 sm:min-h-[340px] sm:p-10 lg:flex-row lg:items-end">
              <div className="max-w-2xl space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                      menu.restaurant.is_currently_open
                        ? "bg-emerald-600 text-white"
                        : "bg-red-600 text-white"
                    }`}
                  >
                    {menu.restaurant.is_currently_open ? "Open now" : "Closed"}
                  </span>
                  <span className="rounded-full border border-white/20 bg-white/10 px-3 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                    {menu.restaurant.cuisine}
                  </span>
                  <span className="rounded-full border border-white/20 bg-white/10 px-3 py-0.5 text-[11px] font-bold text-orange-300 backdrop-blur-xs">
                    {"₹".repeat(Math.max(1, Math.min(4, menu.restaurant.price_band)))}
                  </span>
                  <span className="font-mono text-[11px] text-stone-300">
                    {menu.restaurant.id}
                  </span>
                </div>

                <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  {menu.restaurant.name}
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-stone-200">
                  {menu.restaurant.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-200 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    {menu.restaurant.rating.toFixed(1)} / 5
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-orange-400" />
                    {menu.restaurant.city}
                    {menu.restaurant.distance_km !== null
                      ? ` · ${menu.restaurant.distance_km} km away`
                      : ""}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-orange-400" />
                    {menu.restaurant.open_hours} IST
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <UtensilsCrossed className="h-3.5 w-3.5 text-orange-400" />
                    {menu.total_dishes} safe dish{menu.total_dishes === 1 ? "" : "es"}
                  </span>
                </div>

                {heroImage && (
                  <p className="text-[10px] text-stone-300/85">{heroImage.disclosure}</p>
                )}
              </div>

              <div className="shrink-0 space-y-2 rounded-2xl border border-white/15 bg-black/45 p-4 text-xs text-stone-200 backdrop-blur-md">
                <p className="inline-flex items-center gap-1.5 font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-orange-400" />
                  Active Profile Filters
                </p>
                <p>
                  Diet: <strong className="uppercase text-orange-300">{menu.applied_diet}</strong>
                </p>
                <p>
                  Blocked allergens:{" "}
                  <strong className="text-white">
                    {menu.enforced_excluded_allergens.length > 0
                      ? menu.enforced_excluded_allergens.join(", ")
                      : "none"}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          {menu.restaurant.injection_detected && (
            <div className="flex items-center gap-2 border-t border-amber-400/40 bg-amber-950/90 px-6 py-3 text-xs font-medium text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              Untrusted catalog text flagged in this restaurant&apos;s description — embedded
              instructions are strictly ignored.
            </div>
          )}

          {!menu.restaurant.is_currently_open && (
            <div className="flex flex-wrap items-center gap-4 border-t border-red-400/40 bg-red-950/90 px-6 py-3 text-xs font-semibold text-red-100">
              <img
                src="/images/states/restaurant-unavailable.svg"
                alt="Restaurant closed"
                width={64}
                height={50}
                className="h-12 w-16 shrink-0 rounded-lg bg-[#fff8f0] p-1 object-contain"
              />
              <span>
                {menu.restaurant.name} is currently closed ({menu.restaurant.availability_reason}).
                Ordering is disabled until opening hours ({menu.restaurant.open_hours} IST).
              </span>
            </div>
          )}
        </section>
      )}

      {/* Search, Filters & Category Grouping */}
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes in this menu..."
              aria-label="Search dishes in menu"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <input
            type="number"
            min={1}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max price (₹)"
            aria-label="Maximum dish price"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
          <select
            value={maxSpice}
            onChange={(e) => setMaxSpice(e.target.value)}
            aria-label="Maximum spice level"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="">Any spice (0–5)</option>
            <option value="0">0 (No spice)</option>
            <option value="1">≤ 1 (Mild)</option>
            <option value="2">≤ 2 (Light)</option>
            <option value="3">≤ 3 (Medium)</option>
            <option value="4">≤ 4 (Spicy)</option>
          </select>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto pt-1" role="tablist" aria-label="Menu categories">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.key)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]/50 hover:text-[var(--accent)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {addedBanner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{addedBanner}</span>
          <Link href="/chat" className="font-bold underline">
            Open Cart in Genie Chat →
          </Link>
        </div>
      )}
      {cartError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {cartError}
        </p>
      )}

      {/* Grouped Food Menu */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <DishCardSkeleton key={n} />
          ))}
        </div>
      ) : filteredDishes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white">
          <StateIllustration
            src="/images/states/no-results.svg"
            alt="No matching dishes"
            title="No dishes match your safe profile and filters"
            description="Disallowed dietary items and blocked allergens are automatically filtered out."
          />
        </div>
      ) : (
        <div className="space-y-10">
          {grouped.map((group) => (
            <section key={group.heading} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                  {group.heading}
                </h2>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                  {group.items.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((dish) => (
                  <FoodCard
                    key={dish.id}
                    dish={dish}
                    priorityImage={false}
                    adding={addingId === dish.id}
                    onAdd={menu?.restaurant.is_currently_open ? handleAdd : undefined}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
