import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
        <img
          src="/images/states/no-results.svg"
          alt="Page not found"
          width={180}
          height={130}
          className="mx-auto mb-4 h-28 w-auto"
        />
        <h1 className="text-xl font-bold text-[var(--ink)]">Page not found</h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
          We couldn&apos;t find that page. Head back home or chat with Tadka to order fresh food.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link
            href="/"
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            Go Home
          </Link>
          <Link
            href="/chat"
            className="rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
          >
            Open Tadka Chat
          </Link>
        </div>
      </div>
    </main>
  );
}
