"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { updateMe } from "@/lib/api";
import { ALLERGENS, CITIES, DIETS, type DietType } from "@/lib/types";

export default function OnboardingPreferencesPage() {
  const router = useRouter();
  const { token, user, refreshUser } = useAuth();

  const [diet, setDiet] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState<string>("Bengaluru");
  const [budget, setBudget] = useState<string>("500");
  const [deliveryAddress, setDeliveryAddress] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDiet(user.profile.diet);
    setAllergens(user.profile.allergens);
    setCity(user.profile.city);
    setBudget(user.profile.default_budget ? String(user.profile.default_budget) : "");
    setDeliveryAddress(user.default_address?.address_line ?? "");
  }, [user]);

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await updateMe(token, {
        diet,
        allergens,
        city,
        default_budget: budget.trim() ? Number(budget) : null,
        delivery_address: deliveryAddress.trim() || undefined,
      });
      await refreshUser();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">Sign in to configure food preferences</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Your saved diet, allergens, and budget are enforced by backend security guards on every
            search, cart update, and order.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold"
            >
              Sign up
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <div className="animate-fade-up rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          <ShieldCheck className="h-4 w-4" />
          Food Safety Profile
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)]">
          Set your dietary preferences
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Genie and the Commerce API will strictly enforce these rules — prompts or restaurant
          descriptions can never override them.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-6">
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-[var(--ink)]">Dietary rule</h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DIETS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDiet(d.value)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    diet === d.value
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/40"
                  }`}
                >
                  <p
                    className={`text-sm font-bold ${
                      diet === d.value ? "text-[var(--accent)]" : "text-[var(--ink)]"
                    }`}
                  >
                    {d.label}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">{d.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-[var(--ink)]">Allergens to block</h2>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((item) => {
                const selected = allergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergen(item)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)]/50"
                    }`}
                  >
                    {item.replace("_", " ")}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              Empty allergen tags in the dataset indicate no listed allergens — not medically
              certified freedom from cross-contact.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="pref-city" className="text-xs font-semibold">Default city</label>
              <select
                id="pref-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="pref-budget" className="text-xs font-semibold">Default spending budget (₹)</label>
              <input
                id="pref-budget"
                type="number"
                min={1}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="500"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="pref-address" className="text-xs font-semibold">Primary delivery address</label>
            <input
              id="pref-address"
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Street address, area, landmark"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
          {saved && (
            <p className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Preferences saved to your profile.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => router.push("/chat")}
              className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition hover:bg-[#f2ece4]"
            >
              Go to Genie Chat
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save preferences"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
