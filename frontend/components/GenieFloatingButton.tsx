"use client";

import { motion, useReducedMotion } from "motion/react";

interface GenieFloatingButtonProps {
  onLaunch: (origin: { x: number; y: number }) => void;
  active?: boolean;
  variant?: "bottom-nav" | "desktop";
}

/**
 * Gently pulsing Genie floating action button powered by motion/react.
 * Supports both the central mobile BottomNav centerpiece and a tasteful desktop FAB.
 */
export function GenieFloatingButton({
  onLaunch,
  active = false,
  variant = "bottom-nav",
}: GenieFloatingButtonProps) {
  const reduced = useReducedMotion();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onLaunch({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  const isBottomNav = variant === "bottom-nav";

  return (
    <div
      className={
        isBottomNav
          ? "relative flex flex-1 items-center justify-center"
          : "fixed bottom-6 right-6 z-40 hidden lg:flex"
      }
    >
      {/* Gentle radial lavender-coral pulse halo */}
      {!reduced && (
        <motion.span
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-full ${
            isBottomNav ? "-mt-7 h-16 w-16" : "h-16 w-16"
          }`}
          style={{
            background:
              "radial-gradient(circle, rgba(249,115,22,0.42) 0%, rgba(192,132,252,0.28) 55%, transparent 72%)",
          }}
          animate={{ scale: [1, 1.38, 1], opacity: [0.65, 0.12, 0.65] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        />
      )}

      <motion.button
        type="button"
        aria-label={isBottomNav ? "Open Tadka AI food assistant" : "Launch Tadka AI chat"}
        onClick={handleClick}
        whileHover={reduced ? undefined : { scale: 1.07 }}
        whileTap={reduced ? undefined : { scale: 0.92 }}
        animate={
          reduced
            ? undefined
            : isBottomNav
              ? { y: [0, -3, 0] }
              : { scale: [1, 1.04, 1] }
        }
        transition={{
          duration: 3.1,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className={`relative z-10 flex flex-col items-center justify-center rounded-full border-4 border-[var(--surface)] text-white shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 ${
          isBottomNav ? "-mt-7 h-[62px] w-[62px]" : "h-15 w-15 shadow-2xl"
        } ${
          active
            ? "bg-gradient-to-br from-[#ea580c] to-[#9333ea]"
            : "bg-gradient-to-br from-[#ff8b3d] via-[#ea580c] to-[#c084fc]"
        }`}
      >
        <img
          src="/images/brand/genie-avatar.svg"
          alt=""
          width={28}
          height={28}
          className="h-7 w-7 rounded-full shadow-xs"
        />
        <span className="-mt-0.5 text-[9px] font-extrabold tracking-wide">Tadka</span>
      </motion.button>
    </div>
  );
}
