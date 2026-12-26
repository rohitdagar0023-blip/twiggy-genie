"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

interface EditorialSlide {
  id: string;
  eyebrow: string;
  headline: string;
  accentWord: string;
  subcopy: string;
  ctaLabel: string;
  ctaHref: string;
  isGenieTrigger?: boolean;
  image: string;
  imageAlt: string;
  gradientClass: string;
}

/**
 * Strictly editorial discovery banners — ZERO fabricated discount percentages or fake offers.
 * Only real backend-verified promotions may ever display numerical discounts.
 */
const EDITORIAL_SLIDES: EditorialSlide[] = [
  {
    id: "genie-match",
    eyebrow: "Twiggy Tadka · AI Food Concierge",
    headline: "Hunger has a new",
    accentWord: "shortcut.",
    subcopy:
      "Tell Tadka your craving, spice level, and budget. Every recommendation enforces your saved diet, allergen exclusions, and live restaurant availability.",
    ctaLabel: "Ask Tadka now",
    ctaHref: "/chat",
    isGenieTrigger: true,
    image: "/images/hero/genie-hero-table.jpg",
    imageAlt: "Curated spread of Indian dishes prepared for Twiggy Genie",
    gradientClass: "from-[#1c1917]/92 via-[#1c1917]/74 to-[#1c1917]/28",
  },
  {
    id: "quick-and-budget",
    eyebrow: "Fast & Honest Pricing",
    headline: "Fresh meals made for",
    accentWord: "right now.",
    subcopy:
      "Browse Quick Bites ranked by real prep + Haversine travel time, or discover Budget Meals priced straight from restaurant menus — zero hidden markups.",
    ctaLabel: "Explore restaurants",
    ctaHref: "/restaurants",
    image: "/images/cuisines/south-indian.jpg",
    imageAlt: "Representative South Indian breakfast spread",
    gradientClass: "from-[#1c1917]/90 via-[#2a1a12]/72 to-[#1c1917]/25",
  },
  {
    id: "diet-safe-discovery",
    eyebrow: "Server-Enforced Safety",
    headline: "Eat with confidence,",
    accentWord: "every time.",
    subcopy:
      "Veg, Jain-friendly, eggetarian, or non-veg — Tadka filters out disallowed dishes and blocked allergens on the backend before they ever reach your cart.",
    ctaLabel: "Set your preferences",
    ctaHref: "/onboarding",
    image: "/images/cuisines/north-indian.jpg",
    imageAlt: "Representative North Indian curry and bread spread",
    gradientClass: "from-[#1c1917]/92 via-[#1e1b2e]/74 to-[#1c1917]/30",
  },
];

interface HeroCarouselProps {
  onLaunchGenie?: (origin?: { x: number; y: number }) => void;
}

export function HeroCarousel({ onLaunchGenie }: HeroCarouselProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setActiveIdx((prev) => (prev + 1) % EDITORIAL_SLIDES.length);
      }
    }, 6500);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = EDITORIAL_SLIDES[activeIdx];
  const goPrev = () =>
    setActiveIdx((prev) => (prev - 1 + EDITORIAL_SLIDES.length) % EDITORIAL_SLIDES.length);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % EDITORIAL_SLIDES.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Twiggy Tadka featured discovery stories"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[#1c1917] shadow-lg"
    >
      <div className="relative min-h-[300px] w-full sm:min-h-[350px] lg:min-h-[380px]">
        {!failedImages[slide.id] ? (
          <Image
            key={slide.id}
            src={slide.image}
            alt={slide.imageAlt}
            fill
            priority={activeIdx === 0}
            fetchPriority={activeIdx === 0 ? "high" : undefined}
            quality={82}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 96vw, 1280px"
            className="object-cover object-center transition-opacity duration-500"
            onError={() => setFailedImages((prev) => ({ ...prev, [slide.id]: true }))}
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#2d2520] via-[#1c1917] to-[#4a2614]"
          />
        )}

        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-r ${slide.gradientClass}`}
        />

        <div className="relative z-10 flex min-h-[300px] flex-col justify-between p-6 sm:min-h-[350px] sm:p-10 lg:min-h-[380px] lg:p-12">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-orange-200 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-orange-300" />
              {slide.eyebrow}
            </span>
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={goPrev}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={goNext}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="my-6 max-w-2xl space-y-3 sm:space-y-4">
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.06]">
              {slide.headline}{" "}
              <span className="text-orange-400">{slide.accentWord}</span>
            </h1>
            <p className="max-w-xl text-xs leading-relaxed text-stone-200 sm:text-sm">
              {slide.subcopy}
            </p>
            <div className="pt-1">
              {slide.isGenieTrigger && onLaunchGenie ? (
                <button
                  type="button"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onLaunchGenie({
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-[var(--accent-hover)]"
                >
                  <Sparkles className="h-4 w-4" />
                  {slide.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <Link
                  href={slide.ctaHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-[var(--accent-hover)]"
                >
                  {slide.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2" role="tablist" aria-label="Slide selector">
              {EDITORIAL_SLIDES.map((s, idx) => {
                const active = idx === activeIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Show slide ${idx + 1}: ${s.eyebrow}`}
                    onClick={() => setActiveIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      active ? "w-7 bg-orange-400" : "w-2 bg-white/45 hover:bg-white/75"
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-[10px] font-medium text-stone-300/90">
              Editorial discovery · no unverified discounts
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
