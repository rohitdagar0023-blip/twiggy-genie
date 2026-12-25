"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * Six verified local circular food thumbnails emerging along curved orbital paths.
 * Strictly local assets — zero external URLs or LLM-generated imagery.
 */
const ORBIT_FOODS = [
  { src: "/images/cuisines/south-indian.jpg", alt: "South Indian", finalDeg: -90 },
  { src: "/images/cuisines/north-indian.jpg", alt: "North Indian", finalDeg: -30 },
  { src: "/images/cuisines/biryani.jpg", alt: "Biryani", finalDeg: 30 },
  { src: "/images/cuisines/desserts.jpg", alt: "Desserts", finalDeg: 90 },
  { src: "/images/cuisines/street-food.jpg", alt: "Street Food", finalDeg: 150 },
  { src: "/images/cuisines/chinese.jpg", alt: "Chinese", finalDeg: 210 },
];

const SPARKLES = [
  { angleDeg: -58, dist: 76, color: "#f97316", size: 7, delay: 0.28 },
  { angleDeg: 2, dist: 82, color: "#c084fc", size: 6, delay: 0.36 },
  { angleDeg: 64, dist: 78, color: "#fb7185", size: 7, delay: 0.44 },
  { angleDeg: 128, dist: 80, color: "#ea580c", size: 6, delay: 0.5 },
  { angleDeg: 186, dist: 76, color: "#a855f7", size: 7, delay: 0.56 },
  { angleDeg: 242, dist: 82, color: "#fb923c", size: 5, delay: 0.62 },
];

interface GenieOrbitProps {
  radius?: number;
}

/**
 * Generates curved orbital (x, y) keyframe arrays sweeping from the center
 * along a gentle arc before settling on the final ring position.
 */
function buildArcPath(finalDeg: number, radius: number) {
  const startRad = ((finalDeg - 68) * Math.PI) / 180;
  const midRad = ((finalDeg - 26) * Math.PI) / 180;
  const endRad = (finalDeg * Math.PI) / 180;

  return {
    x: [
      0,
      Math.cos(startRad) * (radius * 0.48),
      Math.cos(midRad) * (radius * 0.92),
      Math.cos(endRad) * radius,
    ],
    y: [
      0,
      Math.sin(startRad) * (radius * 0.48),
      Math.sin(midRad) * (radius * 0.92),
      Math.sin(endRad) * radius,
    ],
  };
}

export function GenieOrbit({ radius = 108 }: GenieOrbitProps) {
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      {/* Subtle ring guide */}
      <motion.div
        className="absolute rounded-full border border-orange-400/35"
        style={{ width: radius * 2, height: radius * 2 }}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: [0.4, 1.04, 1], opacity: [0, 0.75, 0.45] }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* 6 curved-orbit food thumbnails */}
      {ORBIT_FOODS.map((food, idx) => {
        const arc = buildArcPath(food.finalDeg, radius);
        return (
          <motion.div
            key={food.src}
            className="absolute h-13 w-13 overflow-hidden rounded-full border-2 border-white bg-[#fff8f0] shadow-lg sm:h-15 sm:w-15"
            initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: -26 }}
            animate={{
              x: arc.x,
              y: arc.y,
              scale: [0.2, 0.85, 1.08, 1],
              opacity: [0, 0.95, 1, 1],
              rotate: [-26, -8, 6, 0],
            }}
            exit={{ scale: 0.55, opacity: 0 }}
            transition={{
              duration: 0.72,
              delay: 0.14 + idx * 0.075,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <img
              src={food.src}
              alt=""
              width={60}
              height={60}
              className="h-full w-full object-cover"
            />
          </motion.div>
        );
      })}

      {/* Restrained floating sparkle particles */}
      {SPARKLES.map((sp, idx) => {
        const rad = (sp.angleDeg * Math.PI) / 180;
        const tx = Math.cos(rad) * (sp.dist + radius * 0.48);
        const ty = Math.sin(rad) * (sp.dist + radius * 0.48);
        return (
          <motion.span
            key={idx}
            className="absolute rounded-full"
            style={{
              width: sp.size,
              height: sp.size,
              backgroundColor: sp.color,
            }}
            initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
            animate={{
              x: [0, tx * 0.75, tx],
              y: [0, ty * 0.75, ty],
              scale: [0, 1.25, 0.4],
              opacity: [0, 0.95, 0],
            }}
            transition={{
              duration: 0.85,
              delay: sp.delay,
              ease: "easeOut",
            }}
          />
        );
      })}
    </div>
  );
}
