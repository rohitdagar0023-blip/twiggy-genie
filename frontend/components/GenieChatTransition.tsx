"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

interface GenieChatTransitionProps {
  children: ReactNode;
  transitionKey?: string;
}

/**
 * Wraps the actual /chat workspace so settling in from GenieLaunchOverlay feels
 * seamless and continuous without introducing any fake chatbot screen.
 */
export function GenieChatTransition({
  children,
  transitionKey = "genie-chat-workspace",
}: GenieChatTransitionProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <>{children}</>;
  }

  return (
    <motion.div
      key={transitionKey}
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="h-full min-h-0"
    >
      {children}
    </motion.div>
  );
}
