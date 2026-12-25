import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { DishCardSkeleton } from "./Skeletons";
import { StateIllustration } from "./StateIllustration";

interface DiscoveryRailProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  href?: string;
  hrefLabel?: string;
  loading?: boolean;
  emptyMessage?: string;
  isEmpty?: boolean;
  columnsClass?: string;
  mobileCarousel?: boolean;
  children: ReactNode;
}

export function DiscoveryRail({
  eyebrow,
  title,
  subtitle,
  href,
  hrefLabel = "See all",
  loading = false,
  emptyMessage,
  isEmpty = false,
  columnsClass = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  mobileCarousel = false,
  children,
}: DiscoveryRailProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-text)]">
            {eyebrow}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-[var(--muted)]">{subtitle}</p>}
        </div>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            {hrefLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {loading ? (
        <div className={`grid gap-4 ${columnsClass}`}>
          {[1, 2, 3].map((idx) => (
            <DishCardSkeleton key={idx} />
          ))}
        </div>
      ) : isEmpty ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white/80">
          <StateIllustration
            compact
            src="/images/states/no-results.svg"
            alt="No matching dishes"
            title="Nothing matches right now"
            description={emptyMessage ?? "No matching items available right now."}
          />
        </div>
      ) : (
        <div
          className={
            mobileCarousel
              ? `no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:overflow-visible sm:px-0 sm:pb-0 sm:items-stretch ${columnsClass} [&>*]:w-[82vw] [&>*]:max-w-[300px] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto sm:[&>*]:max-w-none`
              : `grid items-stretch gap-4 ${columnsClass}`
          }
        >
          {children}
        </div>
      )}
    </section>
  );
}
