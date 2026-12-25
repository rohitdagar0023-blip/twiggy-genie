import Link from "next/link";
import { Clock, MapPin, ShieldAlert, Star } from "lucide-react";
import type { RestaurantSummary } from "@/lib/types";

interface RestaurantCardProps {
  restaurant: RestaurantSummary;
}

export function RestaurantCard({ restaurant }: RestaurantCardProps) {
  const priceLabel = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));

  return (
    <Link
      href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
      className="group animate-fade-up flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent)]/50 hover:shadow-md"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-[var(--muted)]">
                {restaurant.id}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  restaurant.is_currently_open
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {restaurant.is_currently_open ? "Open" : "Closed"}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-bold tracking-tight text-[var(--ink)] group-hover:text-[var(--accent)]">
              {restaurant.name}
            </h3>
            <p className="text-xs font-medium text-[var(--muted)]">
              {restaurant.cuisine} · {priceLabel}
            </p>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
            {restaurant.rating.toFixed(1)}
          </span>
        </div>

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

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" />
          {restaurant.city}
          {restaurant.distance_km !== null ? ` · ${restaurant.distance_km} km` : ""}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {restaurant.open_hours}
          {restaurant.estimated_travel_minutes !== null
            ? ` · ~${restaurant.estimated_travel_minutes + 15}m`
            : ""}
        </span>
      </div>
    </Link>
  );
}
