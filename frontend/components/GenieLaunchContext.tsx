"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { GenieLaunchOverlay } from "./GenieLaunchOverlay";

interface LaunchState {
  active: boolean;
  launchId: number;
  origin: { x: number; y: number };
  query?: string;
}

interface GenieLaunchContextValue {
  launchGenie: (opts?: { origin?: { x: number; y: number }; query?: string }) => void;
  lastLaunchId: number;
}

const GenieLaunchContext = createContext<GenieLaunchContextValue>({
  launchGenie: () => {},
  lastLaunchId: 0,
});

export function useGenieLaunch() {
  return useContext(GenieLaunchContext);
}

/**
 * Coordinates the replayable motion/react Genie opening animation from any trigger
 * (mobile BottomNav FAB, desktop FAB, Hero CTA, or Replay button in /chat).
 */
export function GenieLaunchProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<LaunchState>({
    active: false,
    launchId: 0,
    origin: { x: 0, y: 0 },
  });

  const completeNavigation = useCallback(
    (query?: string) => {
      setState((prev) => ({ ...prev, active: false }));
      const target = query ? `/chat?q=${encodeURIComponent(query)}` : "/chat";
      if (!query && pathname.startsWith("/chat")) return;
      router.push(target);
    },
    [pathname, router],
  );

  const launchGenie = useCallback(
    (opts?: { origin?: { x: number; y: number }; query?: string }) => {
      if (typeof window === "undefined") {
        completeNavigation(opts?.query);
        return;
      }
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        completeNavigation(opts?.query);
        return;
      }
      const origin = opts?.origin ?? {
        x: window.innerWidth / 2,
        y: window.innerHeight - 48,
      };
      setState((prev) => ({
        active: true,
        launchId: prev.launchId + 1,
        origin,
        query: opts?.query,
      }));
    },
    [completeNavigation],
  );

  const value = useMemo(
    () => ({ launchGenie, lastLaunchId: state.launchId }),
    [launchGenie, state.launchId],
  );

  return (
    <GenieLaunchContext.Provider value={value}>
      {children}
      <GenieLaunchOverlay
        active={state.active}
        launchId={state.launchId}
        origin={state.origin}
        onComplete={() => completeNavigation(state.query)}
      />
    </GenieLaunchContext.Provider>
  );
}
