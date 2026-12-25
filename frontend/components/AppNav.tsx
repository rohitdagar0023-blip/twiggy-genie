"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  LogIn,
  LogOut,
  Package,
  SlidersHorizontal,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "./AuthProvider";

const NAV_ITEMS = [
  { href: "/", label: "Genie Chat", icon: Sparkles },
  { href: "/restaurants", label: "Discover", icon: Compass },
  { href: "/orders", label: "Orders", icon: Package },
  { href: "/onboarding", label: "Preferences", icon: SlidersHorizontal },
  { href: "/profile", label: "Profile", icon: User },
];

export function BrandMark() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-sm font-bold text-white shadow-sm">
        T
      </span>
      <div className="leading-tight">
        <span className="block text-sm font-bold tracking-tight text-[var(--ink)]">
          Twiggy Genie
        </span>
        <span className="block text-[11px] font-medium text-[var(--muted)]">
          Safe AI Ordering
        </span>
      </div>
    </Link>
  );
}

export function AppHeader() {
  const pathname = usePathname();
  const { user, clearSession, cart } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <BrandMark />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden rounded-full border border-[var(--border)] bg-white px-3 py-1 text-xs font-medium text-[var(--muted)] sm:inline-flex">
                {user.profile.city} · {user.profile.diet}
              </span>
              {cart.item_count > 0 && (
                <Link
                  href="/"
                  className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]"
                >
                  {cart.item_count} item{cart.item_count === 1 ? "" : "s"}
                </Link>
              )}
              <button
                type="button"
                onClick={clearSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Log in
              </Link>
              <Link
                href="/signup"
                className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile bottom-row navigation */}
      <nav
        className="flex items-center gap-1 overflow-x-auto border-t border-[var(--border)] px-3 py-2 md:hidden"
        aria-label="Mobile"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--muted)] hover:bg-[#f2ece4]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
