"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
        <img
          src="/images/states/network-error.svg"
          alt="Something went wrong"
          width={180}
          height={130}
          className="mx-auto mb-4 h-28 w-auto"
        />
        <h1 className="text-xl font-bold text-[var(--ink)]">Something went wrong</h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
          {error?.message || "An unexpected error occurred. Your cart and profile are safe on the server."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
