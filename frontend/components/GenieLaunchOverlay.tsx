"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { GenieOrbit } from "./GenieOrbit";

interface GenieLaunchOverlayProps {
  active: boolean;
  launchId: number;
  origin: { x: number; y: number };
  onComplete: () => void;
}

const HEADLINE_WORDS = ["MATCH", "MY", "TASTE"];

/**
 * Replayable 5-stage Twiggy Genie launch overlay powered by motion/react (~1.5s):
 * - Radial coral-lavender glow expanding from the click origin.
 * - Gentle fade over the homepage underneath (minimal blur for mobile GPU smoothness).
 * - Six circular food thumbnails emerging along curved orbital paths via <GenieOrbit />.
 * - Spring burst-up "MATCH MY TASTE" headline + subtle sparkle particles.
 * - Smooth contraction handing off straight to the real /chat interface.
 */
export function GenieLaunchOverlay({
  active,
  launchId,
  origin,
  onComplete,
}: GenieLaunchOverlayProps) {
  const reduced = useReducedMotion();
  const [orbitRadius, setOrbitRadius] = useState(104);

  useEffect(() => {
    const updateRadius = () => {
      setOrbitRadius(window.innerWidth < 640 ? 94 : 116);
    };
    updateRadius();
    window.addEventListener("resize", updateRadius);
    return () => window.removeEventListener("resize", updateRadius);
  }, []);

  useEffect(() => {
    if (!active) return;

    if (reduced) {
      onComplete();
      return;
    }

    const timer = window.setTimeout(onComplete, 1480);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        window.clearTimeout(timer);
        onComplete();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active, launchId, reduced, onComplete]);

  const originX = `${Math.round(origin.x)}px`;
  const originY = `${Math.round(origin.y)}px`;

  return (
    <AnimatePresence mode="wait">
      {active && !reduced && (
        <motion.div
          key={launchId}
          role="dialog"
          aria-modal="true"
          aria-label="Launching Twiggy Genie — Match My Taste"
          onClick={onComplete}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.24, ease: "easeOut" } }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] flex cursor-pointer items-center justify-center overflow-hidden"
        >
          {/* Radial coral-lavender glow fading the homepage underneath */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 backdrop-blur-[2px]"
            style={{
              background: `radial-gradient(circle at ${originX} ${originY}, rgba(251,113,133,0.40) 0%, rgba(249,115,22,0.34) 24%, rgba(192,132,252,0.30) 48%, rgba(250,247,242,0.96) 78%)`,
            }}
          />

          {/* Immediate accessible Skip button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onComplete();
            }}
            className="absolute right-4 top-4 z-20 inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#1c1917]/15 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] shadow-sm transition hover:bg-white"
          >
            Skip
            <X className="h-3.5 w-3.5" />
          </button>

          {/* Centerpiece: Genie avatar + curved food orbit + MATCH MY TASTE */}
          <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
            <div className="relative flex h-[270px] w-[270px] items-center justify-center sm:h-[320px] sm:w-[320px]">
              <GenieOrbit radius={orbitRadius} />

              <motion.div
                className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#f97316] via-[#ea580c] to-[#c084fc] shadow-2xl"
                initial={{ scale: 0.45, rotate: -14, opacity: 0 }}
                animate={{
                  scale: [0.45, 1.12, 1],
                  rotate: [-14, 4, 0],
                  opacity: 1,
                }}
                exit={{ scale: 0.72, opacity: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 290,
                  damping: 20,
                  mass: 0.85,
                }}
              >
                <img
                  src="/images/brand/genie-avatar.svg"
                  alt="Twiggy Genie"
                  width={84}
                  height={84}
                  className="h-20 w-20 rounded-full"
                />
              </motion.div>
            </div>

            {/* Spring burst-up "MATCH MY TASTE" headline */}
            <div className="mt-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-x-2 text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
                {HEADLINE_WORDS.map((word, idx) => (
                  <motion.span
                    key={word}
                    initial={{ y: 28, scale: 0.88, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 20,
                      delay: 0.52 + idx * 0.085,
                    }}
                    className={`inline-block ${
                      word === "TASTE" ? "text-[var(--accent)]" : ""
                    }`}
                  >
                    {word}
                  </motion.span>
                ))}
              </div>
              <motion.p
                initial={{ y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.34, delay: 0.86 }}
                className="text-xs font-medium text-[var(--muted)] sm:text-sm"
              >
                Opening your live Genie concierge…
              </motion.p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
