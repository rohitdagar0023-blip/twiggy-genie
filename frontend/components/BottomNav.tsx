"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Package, User } from "lucide-react";
import { GenieFloatingButton } from "./GenieFloatingButton";
import { useGenieLaunch } from "./GenieLaunchContext";

const LEFT_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/restaurants", label: "Explore", icon: Compass },
];

const RIGHT_ITEMS = [
  { href: "/orders", label: "Orders", icon: Package },
  { href: "/profile", label: "Profile", icon: User },
];

/**
 * Fixed mobile bottom navigation (with central pulsing GenieFloatingButton)
 * plus a tasteful floating Genie button on desktop outside /chat.
 */
export function BottomNav() {
  const pathname = usePathname();
  const { launchGenie } = useGenieLaunch();
  const onChat = pathname.startsWith("/chat");

  const renderLink = ({
    href,
    label,
    icon: Icon,
  }: {
    href: string;
    label: string;
    icon: typeof Home;
  }) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-colors ${
          active
            ? "text-[var(--accent-text)]"
            : "text-[var(--muted)] hover:text-[var(--ink)]"
        }`}
      >
        <Icon className={`h-5 w-5 ${active ? "stroke-[2.4]" : ""}`} />
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 shadow-[0_-6px_24px_rgba(28,25,23,0.06)] backdrop-blur-md lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-between px-2">
          {LEFT_ITEMS.map(renderLink)}

          <GenieFloatingButton
            variant="bottom-nav"
            active={onChat}
            onLaunch={(origin) => launchGenie({ origin })}
          />

          {RIGHT_ITEMS.map(renderLink)}
        </div>
      </nav>

      {/* Desktop floating Genie button (hidden on /chat where Genie is already open) */}
      {!onChat && (
        <GenieFloatingButton
          variant="desktop"
          onLaunch={(origin) => launchGenie({ origin })}
        />
      )}
    </>
  );
}
