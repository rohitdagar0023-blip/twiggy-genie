"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MapPin, Plus, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createAddress } from "@/lib/api";
import { CITIES } from "@/lib/types";

export default function ProfilePage() {
  const { token, user, refreshUser, clearSession } = useAuth();

  const [label, setLabel] = useState("Home");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await createAddress(token, {
        label,
        address_line: addressLine,
        city,
        is_default: isDefault,
      });
      setAddressLine("");
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add address.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">Sign in to view your profile</h1>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <User className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--ink)]">{user.full_name}</h1>
            <p className="text-sm text-[var(--muted)]">{user.email}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href="/onboarding"
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-semibold transition hover:bg-[#f2ece4]"
          >
            Edit preferences
          </Link>
          <button
            type="button"
            onClick={clearSession}
            className="rounded-xl bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
          >
            Sign out
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
          Active Safety Rules
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <dt className="text-xs text-[var(--muted)]">Diet</dt>
            <dd className="mt-1 text-base font-bold capitalize text-[var(--ink)]">
              {user.profile.diet}
            </dd>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <dt className="text-xs text-[var(--muted)]">City</dt>
            <dd className="mt-1 text-base font-bold text-[var(--ink)]">{user.profile.city}</dd>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <dt className="text-xs text-[var(--muted)]">Default Budget</dt>
            <dd className="mt-1 text-base font-bold text-[var(--ink)]">
              {user.profile.default_budget ? `₹${user.profile.default_budget}` : "Not set"}
            </dd>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <dt className="text-xs text-[var(--muted)]">Blocked Allergens</dt>
            <dd className="mt-1 text-sm font-semibold capitalize text-[var(--ink)]">
              {user.profile.allergens.length > 0
                ? user.profile.allergens.join(", ").replaceAll("_", " ")
                : "None listed"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <MapPin className="h-4 w-4 text-[var(--accent)]" />
            Saved Delivery Addresses
          </h2>
          <ul className="mt-4 space-y-3">
            {user.addresses.length === 0 ? (
              <li className="text-xs text-[var(--muted)]">No saved addresses yet.</li>
            ) : (
              user.addresses.map((addr) => (
                <li
                  key={addr.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">{addr.label}</span>
                    {addr.is_default && (
                      <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">{addr.address_line}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">{addr.city}</p>
                </li>
              ))
            )}
          </ul>
        </div>

        <form
          onSubmit={(e) => void handleAddAddress(e)}
          className="space-y-4 rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <Plus className="h-4 w-4 text-[var(--accent)]" />
            Add New Address
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              aria-label="Address label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (Home/Work)"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            />
            <select
              aria-label="Address city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            aria-label="Street address"
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="Street address, area, landmark"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Set as default delivery address
          </label>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] w-full rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Address"}
          </button>
        </form>
      </section>
    </main>
  );
}
