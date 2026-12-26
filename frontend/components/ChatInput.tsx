"use client";

import Link from "next/link";
import {
  AlertCircle,
  Mic,
  Plus,
  SendHorizontal,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

interface VoiceInputController {
  recognitionSupported: boolean;
  isListening: boolean;
  voiceError: string | null;
  clearVoiceError: () => void;
  startListening: (opts: {
    baseText: string;
    onTranscript: (text: string) => void;
  }) => void;
  stopListening: () => void;
  cancelListening: (restoreText: string, onTranscript: (text: string) => void) => void;
}

interface ChatInputProps {
  disabled?: boolean;
  onSend: (text: string) => void;
  onOpenCart?: () => void;
  cartCount?: number;
  placeholder?: string;
  voice?: VoiceInputController;
}

const QUICK_ACTIONS = [
  { label: "Preview cart & full bill", prompt: "Preview my current cart and total with all charges" },
  { label: "Show cheaper option", prompt: "Find a cheaper open alternative matching my profile" },
  { label: "Make it less spicy", prompt: "Make it less spicy" },
  { label: "Show me another option", prompt: "Show me another option" },
];

const WAVE_BARS = [0, 0.14, 0.28, 0.08, 0.22, 0.36, 0.12];

export function ChatInput({
  disabled = false,
  onSend,
  onOpenCart,
  cartCount = 0,
  placeholder = "Ask Tadka anything about food...",
  voice,
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const preListenTextRef = useRef("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value]);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  const submit = () => {
    if (voice?.isListening) voice.stopListening();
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

  const handleMicClick = () => {
    if (!voice) return;
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    preListenTextRef.current = value;
    voice.startListening({
      baseText: value,
      onTranscript: (text) => setValue(text),
    });
  };

  const isListening = Boolean(voice?.isListening);

  return (
    <div ref={menuRef} className="relative space-y-1.5">
      {voice?.voiceError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            {voice.voiceError}
          </span>
          <button
            type="button"
            aria-label="Dismiss voice notice"
            onClick={voice.clearVoiceError}
            className="rounded p-0.5 text-amber-800 hover:bg-amber-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {menuOpen && (
        <div
          role="menu"
          aria-label="Tadka quick actions"
          className="absolute bottom-[calc(100%+8px)] left-0 z-30 w-64 rounded-2xl border border-[var(--border)] bg-white p-2 shadow-xl"
        >
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Real Tadka Actions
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

      {/* Listening state status bar with animated waveform */}
      {isListening && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-200 bg-gradient-to-r from-[#fff1ec] via-[#fff8f3] to-[#f5edff] px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="flex h-5 items-center gap-[3px]" aria-hidden="true">
              {WAVE_BARS.map((delay, i) => (
                <span
                  key={i}
                  className="voice-wave-bar inline-block w-[3px] rounded-full bg-gradient-to-t from-[#ea580c] to-[#a855f7]"
                  style={{ height: i % 2 === 0 ? "16px" : "10px", animationDelay: `${delay}s` }}
                />
              ))}
            </span>
            <span className="font-semibold text-[var(--ink)]">
              Listening… edit transcript anytime
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                voice?.cancelListening(preListenTextRef.current, (t) => setValue(t))
              }
              className="rounded-lg border border-[var(--border)] bg-white px-2 py-0.5 font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => voice?.stopListening()}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--ink)] px-2 py-0.5 font-semibold text-white hover:bg-stone-800"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Signature composer: [ + ] [ Ask Genie anything about food... ] [ mic ] [ Send ] */}
      <form
        onSubmit={handleSubmit}
        className={`flex items-end gap-1.5 rounded-2xl border bg-white p-1.5 shadow-sm transition ${
          isListening
            ? "border-purple-300 ring-2 ring-purple-200/70"
            : "border-[var(--border)] focus-within:border-[var(--accent)]"
        }`}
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
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isListening ? "Speak now..." : placeholder}
          aria-label="Ask Tadka anything about food"
          className="max-h-32 min-h-[44px] flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2.5 text-base leading-6 text-[var(--ink)] outline-none placeholder:truncate placeholder:text-[var(--muted)] disabled:opacity-50 sm:text-sm sm:leading-5"
        />

        {voice && (
          <button
            type="button"
            disabled={disabled}
            onClick={handleMicClick}
            aria-pressed={isListening}
            aria-label={
              !voice.recognitionSupported
                ? "Voice input unavailable in this browser"
                : isListening
                  ? "Stop voice recording"
                  : "Start voice input"
            }
            title={
              !voice.recognitionSupported
                ? "Voice input not supported in this browser — type instead"
                : isListening
                  ? "Stop recording"
                  : "Speak in English or Hinglish (sweet voice playback)"
            }
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
              isListening
                ? "border-purple-400 bg-gradient-to-br from-[#fb7185] to-[#a855f7] text-white shadow-sm"
                : voice.recognitionSupported
                  ? "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-stone-400"
            }`}
          >
            {isListening ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
          </button>
        )}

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
