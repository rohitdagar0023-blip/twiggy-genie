"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Utensils } from "lucide-react";
import rawCredits from "@/src/data/image-credits.json";
import { getDishImage } from "@/src/lib/getDishImage";

interface CreditEntry {
  filename: string;
  source: string | null;
  photographer: string | null;
  sourcePage: string | null;
  license: string | null;
  verified: boolean;
}

const creditsByPath = new Map<string, CreditEntry>(
  (rawCredits as { assets: CreditEntry[] }).assets.map((a) => [a.filename, a]),
);

interface DishImageProps {
  dishId?: string;
  name: string;
  cuisine?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  className?: string;
  showDisclosure?: boolean;
  showCredit?: boolean;
}

/**
 * Reusable Next.js Image component for Twiggy dishes (consistent 4:3 aspect ratio).
 * Falls back cleanly through verified local assets (dish -> cuisine -> default)
 * with shimmer loading placeholder and never renders broken image icons.
 */
export function DishImage({
  dishId,
  name,
  cuisine,
  priority = false,
  width = 640,
  height = 480,
  className = "",
  showDisclosure = true,
  showCredit = false,
}: DishImageProps) {
  const resolved = useMemo(
    () => getDishImage({ dishId, name, cuisine }),
    [dishId, name, cuisine],
  );

  // Only attempt Next.js <Image> on entries actually verified on disk inside the fallback chain.
  const candidateList = useMemo(() => {
    return resolved.fallbackChain.filter((p) => creditsByPath.get(p)?.verified === true);
  }, [resolved]);

  const [attemptIdx, setAttemptIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const activeSrc = candidateList[attemptIdx] ?? null;
  const credit = activeSrc ? creditsByPath.get(activeSrc) : undefined;
  const isFallbackCuisine = Boolean(activeSrc && activeSrc.startsWith("/images/cuisines/"));
  const hasVerifiedCredit = Boolean(credit?.verified && credit.photographer && credit.source);

  return (
    <div
      className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--border)] bg-gradient-to-br from-[#fff5ea] via-[#faf3ea] to-[#f2e7da] ${className}`}
    >
      {activeSrc && !loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#f4ede4] via-[#fff8f0] to-[#f4ede4]"
        />
      )}

      {activeSrc ? (
        <Image
          src={activeSrc}
          alt={resolved.alt}
          width={width}
          height={height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          priority={priority}
          quality={82}
          sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw"
          className={`h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.04] ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            setAttemptIdx((prev) => prev + 1);
          }}
        />
      ) : (
        <div
          role="img"
          aria-label={resolved.alt}
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-[var(--accent)] shadow-xs">
            <Utensils className="h-5 w-5" />
          </span>
          <span className="line-clamp-1 text-[11px] font-semibold text-[var(--ink)]/80">
            {resolved.baseName}
          </span>
          <span className="text-[10px] font-medium text-[var(--muted)]">
            {cuisine ? `${cuisine} · Photo pending` : "Curated photo pending"}
          </span>
        </div>
      )}

      {showDisclosure && resolved.isRepresentativeCombo && (
        <span
          title={resolved.disclosure ?? "Representative main-dish photograph"}
          className="absolute left-2 top-2 rounded-full bg-[#1c1917]/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs"
        >
          Representative photo
        </span>
      )}

      {showDisclosure && !resolved.isRepresentativeCombo && isFallbackCuisine && (
        <span
          title="Representative cuisine photograph"
          className="absolute left-2 top-2 rounded-full bg-[#1c1917]/65 px-2 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-xs"
        >
          {cuisine ?? "Cuisine"} photo
        </span>
      )}

      {showCredit && hasVerifiedCredit && credit && (
        <span className="absolute bottom-1.5 right-2 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-medium text-white/95 backdrop-blur-xs">
          {credit.photographer} · {credit.source}
        </span>
      )}
    </div>
  );
}
