import type { ReactNode } from "react";

interface StateIllustrationProps {
  src: string;
  alt: string;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

/**
 * Reusable empty/error/success illustration block backed by original local Twiggy Genie SVGs.
 * Uses plain <img> so crisp vector SVGs never incur raster optimization overhead.
 */
export function StateIllustration({
  src,
  alt,
  title,
  description,
  action,
  compact = false,
}: StateIllustrationProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? "px-3 py-5" : "px-6 py-10"
      }`}
    >
      <img
        src={src}
        alt={alt}
        width={compact ? 148 : 200}
        height={compact ? 114 : 154}
        className={`h-auto select-none object-contain ${compact ? "w-36" : "w-48"}`}
      />
      <p
        className={`mt-2 font-bold text-[var(--ink)] ${
          compact ? "text-sm" : "text-base"
        }`}
      >
        {title}
      </p>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--muted)]">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
