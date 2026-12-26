"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, ShieldCheck, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { loginRequest } from "@/lib/api";

const DEMO_EMAIL = "demo@twiggygenie.app";
const DEMO_PASSWORD = "TwiggyDemo!2026";

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"email" | "password" | null>(null);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await loginRequest(loginEmail, loginPassword);
      setSession(resp.token, resp.user);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleCopy = async (field: "email" | "password", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handleFillAndSignIn = async () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    await performLogin(DEMO_EMAIL, DEMO_PASSWORD);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-4xl items-center px-4 py-10 sm:px-6">
      <div className="grid w-full grid-cols-1 gap-5 md:grid-cols-[1.1fr_0.9fr]">
        {/* Left: Login Form */}
        <div className="animate-fade-up rounded-3xl border border-[var(--border)] bg-white p-7 shadow-sm sm:p-8">
          <img
            src="/images/brand/twiggy-wordmark.svg"
            alt="Twiggy Tadka"
            width={210}
            height={42}
            className="mb-4 h-10 w-auto"
          />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            Welcome back
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)]">
            Log in to Twiggy Tadka
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Your dietary rules, allergen protections, and cart stay synced across devices.
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-semibold text-[var(--ink)]">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-semibold text-[var(--ink)]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--accent)]"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Log in"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--muted)]">
            New to Twiggy Tadka?{" "}
            <Link href="/signup" className="font-semibold text-[var(--accent)] hover:underline">
              Create an account
            </Link>
          </p>
        </div>

        {/* Right: Demo Account Suggestion Box */}
        <aside className="animate-fade-up flex flex-col justify-between rounded-3xl border border-[var(--accent)]/30 bg-gradient-to-br from-[#fff8f0] via-white to-[#f6effb] p-7 shadow-sm sm:p-8">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
              <Sparkles className="h-3.5 w-3.5" />
              Try Demo Account
            </span>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                Explore Twiggy Tadka instantly
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                Use this ready-made reviewer account to test Tadka AI chat, MCP tools, cart sync,
                and safety guardrails — no signup required.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="rounded-2xl border border-[var(--border)] bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Demo Email
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("email", DEMO_EMAIL)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
                  >
                    {copiedField === "email" ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 select-all break-all font-mono text-xs font-semibold text-[var(--ink)]">
                  {DEMO_EMAIL}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Demo Password
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("password", DEMO_PASSWORD)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
                  >
                    {copiedField === "password" ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 select-all font-mono text-xs font-semibold text-[var(--ink)]">
                  {DEMO_PASSWORD}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900">
              <p className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Saved Demo Profile
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-800">
                Bengaluru · Veg · Blocked allergen: <strong>peanut</strong> · Budget:{" "}
                <strong>₹500</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleFillAndSignIn()}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Signing in..." : "Fill & Sign In"}
          </button>
        </aside>
      </div>
    </main>
  );
}
