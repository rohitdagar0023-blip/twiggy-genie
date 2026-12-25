"use client";

import Link from "next/link";
import { Clock, MapPin, ShieldAlert, Star, UtensilsCrossed } from "lucide-react";
import type { RestaurantSummary } from "@/lib/types";
import { RestaurantImage } from "./RestaurantImage";

interface RestaurantCardProps {
  restaurant: RestaurantSummary;
}

export function RestaurantCard({ restaurant }: RestaurantCardProps) {
  const priceLabel = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));

  return (
    <Link
      href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
      aria-label={`View ${restaurant.name} (${restaurant.cuisine}, ${restaurant.is_currently_open ? "Open" : "Closed"})`}
      className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-colors duration-150 hover:border-[var(--accent)]/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      {/* 4:3 Representative Cuisine Photograph via reusable RestaurantImage */}
      <div className="relative">
        <RestaurantImage
          restaurantId={restaurant.id}
          name={restaurant.name}
          cuisine={restaurant.cuisine}
          showDisclosureBadge
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1c1917]/55 to-transparent"
        />

        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-xs ${
            restaurant.is_currently_open
              ? "bg-emerald-600 text-white"
              : "bg-red-600 text-white"
          }`}
        >
          {restaurant.is_currently_open ? "Open now" : "Closed"}
        </span>

        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[var(--ink)] shadow-xs tabular-nums">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
          {restaurant.rating.toFixed(1)}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span className="truncate font-semibold text-[var(--accent)]">
              {restaurant.cuisine}
            </span>
            <span className="shrink-0 font-bold text-[var(--ink)]" title={`Price band ${restaurant.price_band}/4`}>
              {priceLabel}
            </span>
          </div>

          <h3 className="text-base font-bold tracking-tight text-[var(--ink)] group-hover:text-[var(--accent)]">
            {restaurant.name}
          </h3>

          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">
            {restaurant.description}
          </p>

          {restaurant.injection_detected && (
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              Untrusted catalog text flagged — instructions ignored.
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--muted)] tabular-nums">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            {restaurant.city}
            {restaurant.distance_km !== null ? ` · ${restaurant.distance_km} km` : ""}
          </span>
          <span className="inline-flex items-center justify-end gap-1 truncate">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {restaurant.open_hours}
          </span>
          <span className="inline-flex items-center gap-1">
            <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
            {restaurant.available_dishes_count != null
              ? `${restaurant.available_dishes_count} safe dish${restaurant.available_dishes_count === 1 ? "" : "es"}`
              : "View menu"}
          </span>
          <span className="text-right font-semibold text-[var(--ink)]">
            {restaurant.is_currently_open
              ? restaurant.estimated_travel_minutes != null
                ? `~${restaurant.estimated_travel_minutes + 15} min ETA`
                : "Orderable"
              : "Not accepting orders"}
          </span>
        </div>
      </div>
    </Link>
  );
}
