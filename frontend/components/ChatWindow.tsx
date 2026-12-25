"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import type { ChatMessageItem, OrderPreviewResponse } from "@/lib/types";
import { ChatInput } from "./ChatInput";
import { MessageBubble } from "./MessageBubble";

const SUGGESTED_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Get me a light Jain lunch without gluten",
  "Show open South Indian restaurants near me",
  "Preview my current cart and total with charges",
];

interface ChatWindowProps {
  messages: ChatMessageItem[];
  isLoading: boolean;
  streamingMessageId?: string | null;
  error?: string | null;
  onSend: (text: string) => void;
  onAddDish?: (dishId: string) => Promise<void> | void;
  onConfirmPreview?: (opts: {
    confirmed: boolean;
    secondConfirmed: boolean;
    budgetOverrideApproved: boolean;
    preview: OrderPreviewResponse;
  }) => Promise<void> | void;
  onCancelPreview?: () => void;
  addingDishId?: string | null;
  confirmSubmitting?: boolean;
  confirmError?: string | null;
  userSummary?: string;
}

export function ChatWindow({
  messages,
  isLoading,
  streamingMessageId = null,
  error = null,
  onSend,
  onAddDish,
  onConfirmPreview,
  onCancelPreview,
  addingDishId = null,
  confirmSubmitting = false,
  confirmError = null,
  userSummary,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  return (
    <section className="flex h-full min-h-[540px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-white px-5 py-3.5 rounded-t-2xl">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-sm font-bold text-[var(--ink)]">Genie Food Assistant</h1>
            <p className="text-[11px] text-[var(--muted)]">
              {userSummary ?? "Diet, allergen, budget & confirmation checks enforced on server"}
            </p>
          </div>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-xl font-bold tracking-tight text-[var(--ink)]">
              What are you craving today?
            </h2>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              Every search, cart addition, and order respects your saved dietary rules, allergen
              exclusions, budget, and explicit confirmation gate.
            </p>

            <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSend(prompt)}
                  className="rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-left text-xs font-medium text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              streaming={streamingMessageId === msg.id}
              onAddDish={onAddDish}
              onConfirmPreview={onConfirmPreview}
              onCancelPreview={onCancelPreview}
              addingDishId={addingDishId}
              confirmSubmitting={confirmSubmitting}
              confirmError={confirmError}
            />
          ))
        )}

        {isLoading && !streamingMessageId && (
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="inline-flex items-center gap-1 rounded-2xl border border-[var(--border)] bg-white px-4 py-3">
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-[var(--border)] bg-white px-4 py-3 rounded-b-2xl">
        <ChatInput disabled={isLoading} onSend={onSend} />
        <p className="text-center text-[10px] text-[var(--muted)]">
          Empty allergen lists indicate no listed dataset allergens — not certified freedom from
          cross-contact.
        </p>
      </div>
    </section>
  );
}
