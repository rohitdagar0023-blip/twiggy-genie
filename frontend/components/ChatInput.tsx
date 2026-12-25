"use client";

import Link from "next/link";
import { Plus, SendHorizontal, ShoppingBag, SlidersHorizontal, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

interface ChatInputProps {
  disabled?: boolean;
  onSend: (text: string) => void;
  onOpenCart?: () => void;
  cartCount?: number;
  placeholder?: string;
}

const QUICK_ACTIONS = [
  { label: "Preview cart & full bill", prompt: "Preview my current cart and total with all charges" },
  { label: "Show cheaper option", prompt: "Find a cheaper open alternative matching my profile" },
  { label: "Make it less spicy", prompt: "Make it less spicy" },
  { label: "Show me another option", prompt: "Show me another option" },
];

export function ChatInput({
  disabled = false,
  onSend,
  onOpenCart,
  cartCount = 0,
  placeholder = "Ask Genie...",
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div ref={menuRef} className="relative">
      {menuOpen && (
        <div
          role="menu"
          aria-label="Genie quick actions"
          className="absolute bottom-[calc(100%+8px)] left-0 z-30 w-64 rounded-2xl border border-[var(--border)] bg-white p-2 shadow-xl"
        >
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Real Genie Actions
          </p>
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setMenuOpen(false);
                onSend(a.prompt);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--accent-soft)]/70 hover:text-[var(--accent-text)] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              {a.label}
            </button>
          ))}
          <Link
            href="/onboarding"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-[var(--border)] px-2.5 py-2 pt-2.5 text-left text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--ink)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            Update diet &amp; allergens
          </Link>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-1.5 rounded-2xl border border-[var(--border)] bg-white p-1.5 shadow-sm focus-within:border-[var(--accent)]"
      >
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-label="Open quick actions menu"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
            menuOpen
              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
          }`}
        >
          <Plus className={`h-4 w-4 transition-transform ${menuOpen ? "rotate-45" : ""}`} />
        </button>

        <textarea
          rows={1}
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="max-h-32 min-h-[44px] flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2.5 text-base leading-6 text-[var(--ink)] outline-none placeholder:truncate placeholder:text-[var(--muted)] disabled:opacity-50 sm:text-sm sm:leading-5"
        />

        {onOpenCart && (
          <button
            type="button"
            aria-label={`Open live cart (${cartCount} items)`}
            onClick={onOpenCart}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] lg:hidden"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        )}

        <button
          type="submit"
          disabled={disabled || !value.trim()}
          aria-label="Send message"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-stone-300"
        >
          <SendHorizontal className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
