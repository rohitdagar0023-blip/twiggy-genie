"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Utensils } from "lucide-react";
import rawCredits from "@/src/data/image-credits.json";
import { getRestaurantImage } from "@/src/lib/getRestaurantImage";

interface CreditEntry {
  filename: string;
  verified: boolean;
}

const verifiedPaths = new Set(
  (rawCredits as { assets: CreditEntry[] }).assets
    .filter((a) => a.verified)
    .map((a) => a.filename),
);

interface RestaurantImageProps {
  restaurantId?: string;
  name: string;
  cuisine: string;
  priority?: boolean;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  imgClassName?: string;
  showDisclosureBadge?: boolean;
}

/**
 * Reusable Next.js Image wrapper for Twiggy restaurants.
 * Resolves strictly through getRestaurantImage() using verified local cuisine photos
 * — never invents restaurant logos, storefronts, or interiors.
 */
export function RestaurantImage({
  restaurantId,
  name,
  cuisine,
  priority = false,
  fill = false,
  width = 640,
  height = 480,
  sizes = "(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw",
  className = "",
  imgClassName = "",
  showDisclosureBadge = false,
}: RestaurantImageProps) {
  const resolved = useMemo(
    () =>
      getRestaurantImage({
        restaurantId,
        name,
        cuisine,
        availableFiles: verifiedPaths,
      }),
    [restaurantId, name, cuisine],
  );
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#fff5ea] via-[#faf3ea] to-[#f2e7da] ${
        fill ? "h-full w-full" : "aspect-[4/3] w-full"
      } ${className}`}
    >
      {resolved.verified && !failed ? (
        <>
          {!priority && !loaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#f4ede4] via-[#fff8f0] to-[#f4ede4]"
            />
          )}
          {fill ? (
            <Image
              src={resolved.src}
              alt={resolved.alt}
              fill
              priority={priority}
              fetchPriority={priority ? "high" : undefined}
              quality={82}
              sizes={sizes}
              className={`object-cover object-center ${imgClassName}`}
              onError={() => setFailed(true)}
            />
          ) : (
            <Image
              src={resolved.src}
              alt={resolved.alt}
              width={width}
              height={height}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              priority={priority}
              quality={80}
              sizes={sizes}
              className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                loaded ? "opacity-100" : "opacity-0"
              } ${imgClassName}`}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
            />
          )}
        </>
      ) : (
        <div
          role="img"
          aria-label={resolved.alt}
          className="flex h-full w-full flex-col items-center justify-center gap-1 text-[var(--muted)]"
        >
          <Utensils className="h-6 w-6 text-[var(--accent)]" />
          <span className="text-[11px] font-medium">{cuisine}</span>
        </div>
      )}

      {showDisclosureBadge && (
        <span
          title={resolved.disclosure}
          className="absolute bottom-2 left-3 rounded bg-[#1c1917]/65 px-2 py-0.5 text-[9px] font-medium text-white/95 backdrop-blur-xs"
        >
          {cuisine} · representative photo
        </span>
      )}
    </div>
  );
}
