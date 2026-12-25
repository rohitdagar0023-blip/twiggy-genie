"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Heart,
  Home,
  LogIn,
  LogOut,
  Package,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  User,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "./AuthProvider";
import { FavouritesDrawer } from "./FavouritesDrawer";
import { useGenieLaunch } from "./GenieLaunchContext";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/chat", label: "Tadka Chat", icon: Sparkles },
  { href: "/restaurants", label: "Discover", icon: Compass },
  { href: "/orders", label: "Orders", icon: Package },
  { href: "/onboarding", label: "Preferences", icon: SlidersHorizontal },
  { href: "/profile", label: "Profile", icon: User },
];

export function BrandMark() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <img
        src="/images/brand/twiggy-favicon.svg"
        alt="Twiggy Tadka logo"
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-xl shadow-sm"
      />
      <div className="leading-tight whitespace-nowrap">
        <span className="block text-sm font-bold tracking-tight text-[var(--ink)]">
          Twiggy <span className="text-[var(--accent)]">Tadka</span>
        </span>
        <span className="hidden text-[11px] font-medium text-[var(--muted)] sm:block">
          AI Food Concierge
        </span>
      </div>
    </Link>
  );
}

export function AppHeader() {
  const pathname = usePathname();
  const { user, clearSession, cart } = useAuth();
  const { launchGenie } = useGenieLaunch();
  const [favOpen, setFavOpen] = useState(false);

  return (
    <>
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        <BrandMark />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            if (href === "/chat") {
              return (
                <button
                  key={href}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    launchGenie({
                      origin: {
                        x: rect.left + rect.width / 2,
                        y: rect.top + rect.height / 2,
                      },
                    });
                  }}
                  className={`flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="h-4 w-4 text-[var(--accent)]" />
                  {label}
                </button>
              );
            }
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    : "text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Open saved favourites"
            onClick={() => setFavOpen(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-white text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
          >
            <Heart className="h-4 w-4" />
          </button>
          {user ? (
            <>
              <span className="hidden rounded-full border border-[var(--border)] bg-white px-3 py-1 text-xs font-medium text-[var(--muted)] md:inline-flex">
                {user.profile.city} · {user.profile.diet}
              </span>
              {cart.item_count > 0 && (
                <Link
                  href="/chat"
                  aria-label={`Open live cart with ${cart.item_count} items`}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-text)] tabular-nums"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{cart.item_count}</span>
                </Link>
              )}
              <button
                type="button"
                aria-label="Sign out"
                onClick={clearSession}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-2.5 text-xs font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] sm:px-3"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/login"
                className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-2.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4] sm:px-3"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Log in</span>
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-9 shrink-0 whitespace-nowrap items-center rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
    <FavouritesDrawer open={favOpen} onClose={() => setFavOpen(false)} />
    </>
  );
}
