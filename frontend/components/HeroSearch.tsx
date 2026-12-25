"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { CITIES, type UserMe } from "@/lib/types";

interface HeroSearchProps {
  selectedCity: string;
  onCityChange: (city: string) => void;
  user: UserMe | null;
}

const STARTER_PROMPTS = [
  "Spicy veg dinner under ₹350",
  "Quick Jain lunch in 25 min",
  "Mild high-rated South Indian",
  "Top biryani open near me",
];

export function HeroSearch({ selectedCity, onCityChange, user }: HeroSearchProps) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [heroFailed, setHeroFailed] = useState(false);

  const launchChat = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned) {
      router.push("/chat");
      return;
    }
    router.push(`/chat?q=${encodeURIComponent(cleaned)}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    launchChat(prompt);
  };

  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-[var(--border)] bg-[#1c1917] shadow-lg">
      {/* Large editorial Indian food hero photograph with warm charcoal gradient scrim */}
      <div className="relative min-h-[470px] w-full sm:min-h-[520px] lg:min-h-[540px]">
        {!heroFailed ? (
          <Image
            src="/images/hero/genie-hero-table.jpg"
            alt="Curated spread of Indian dishes prepared for Twiggy Genie"
            fill
            priority
            fetchPriority="high"
            quality={82}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 96vw, 1280px"
            className="object-cover object-center"
            onError={() => setHeroFailed(true)}
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#2d2520] via-[#1c1917] to-[#4a2614]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#1c1917]/92 via-[#1c1917]/75 to-[#1c1917]/30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#1c1917]/80 via-transparent to-[#1c1917]/35"
        />

        <div className="relative z-10 flex min-h-[470px] flex-col justify-between p-6 sm:min-h-[520px] sm:p-10 lg:min-h-[540px] lg:p-14">
          {/* Top Bar: Twiggy Branding + Location Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 backdrop-blur-md">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-extrabold text-white">
                T
              </span>
              <span className="text-xs font-bold tracking-wide text-white">
                Twiggy · Powered by Genie
              </span>
            </div>

            <label className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] shadow-sm">
              <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="sr-only">Delivery city</span>
              <select
                value={selectedCity}
                onChange={(e) => onCityChange(e.target.value)}
                aria-label="Select delivery city"
                className="cursor-pointer bg-transparent pr-1 font-semibold outline-none"
              >
                {CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Center-Left Editorial Headline, Genie Subheading & Search Bar */}
          <div className="my-8 max-w-2xl space-y-5">
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.06]">
              Hunger has a new <span className="text-orange-400">shortcut.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-stone-200 sm:text-base">
              Meet <strong className="text-white">Genie</strong> — your personal AI food concierge.
              Ask in plain English and get backend-verified picks tailored to{" "}
              {user ? (
                <>
                  <strong className="text-orange-300 uppercase">{user.profile.diet}</strong>
                  {user.profile.allergens.length > 0
                    ? ` · no ${user.profile.allergens.join(", ")}`
                    : ""}
                  {user.profile.default_budget !== null
                    ? ` · ₹${user.profile.default_budget} budget`
                    : ""}
                  {" in "}
                  <strong className="text-white">{selectedCity}</strong>.
                </>
              ) : (
                "your diet, allergens, budget, and live restaurant availability — with explicit approval before every order."
              )}
            </p>

            {/* Primary Search / Chat Bar */}
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white p-2 shadow-2xl sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
                <Sparkles className="h-5 w-5 shrink-0 text-[var(--accent)]" />
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask Genie: spicy veg under ₹300..."
                  aria-label="Ask Genie what you want to eat"
                  className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/80 outline-none sm:text-base"
                />
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent-hover)]"
              >
                Chat with Genie
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Starter Prompts */}
            <div className="flex flex-wrap items-center gap-2">
              {STARTER_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => launchChat(chip)}
                  className="rounded-full border border-white/25 bg-black/35 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition hover:border-orange-400 hover:bg-[var(--accent)]"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Trust Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-orange-400" />
              Diet, allergen, budget &amp; double-confirmation (&gt; ₹2,000) enforced in backend code
            </span>
            {!user && (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-[var(--ink)] transition hover:bg-orange-100"
                >
                  Sign up free
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
