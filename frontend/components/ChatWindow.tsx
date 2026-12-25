"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { AlertCircle, ArrowLeft, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useVoiceAssistant } from "@/hooks/useVoiceAssistant";
import { getContextualQuickActions } from "@/lib/contextual-actions";
import type {
  ChatMessageItem,
  Dish,
  GenieConversationState,
  GenieTurnPhase,
  OrderPreviewResponse,
  UserMe,
} from "@/lib/types";
import { ChatInput } from "./ChatInput";
import { CompareTray, type ComparableDishItem } from "./CompareTray";
import { GenieWelcomeHub } from "./GenieWelcomeHub";
import { MessageBubble } from "./MessageBubble";

const PHASE_BADGE: Record<GenieTurnPhase, { label: string; cls: string }> = {
  discovery: { label: "Discovering", cls: "bg-[var(--accent-soft)] text-[var(--accent)]" },
  cart_building: { label: "Building cart", cls: "bg-sky-50 text-sky-700" },
  awaiting_approval: { label: "Awaiting approval", cls: "bg-amber-50 text-amber-800" },
  awaiting_second_approval: {
    label: "2nd approval (> ₹2,000)",
    cls: "bg-red-50 text-red-700",
  },
  post_order: { label: "Order placed", cls: "bg-emerald-50 text-emerald-700" },
};

interface ChatWindowProps {
  messages: ChatMessageItem[];
  isLoading: boolean;
  streamingMessageId?: string | null;
  error?: string | null;
  onSend: (text: string) => void;
  onAddDish?: (dishId: string) => Promise<void> | void;
  comparedItems?: ComparableDishItem[];
  onToggleCompare?: (dish: Dish, reasons?: string[]) => void;
  onRemoveCompare?: (dishId: string) => void;
  onClearCompare?: () => void;
  onAskFollowUp?: (dish: Dish) => void;
  onConfirmPreview?: (opts: {
    confirmed: boolean;
    secondConfirmed: boolean;
    budgetOverrideApproved: boolean;
    preview: OrderPreviewResponse;
  }) => Promise<void> | void;
  onCancelPreview?: () => void;
  onAdvanceOrder?: (orderId: string) => Promise<void> | void;
  onRefreshOrder?: (orderId: string) => Promise<void> | void;
  updatingOrderId?: string | null;
  addingDishId?: string | null;
  confirmSubmitting?: boolean;
  confirmError?: string | null;
  token?: string | null;
  user?: UserMe | null;
  userSummary?: string;
  greetingName?: string | null;
  cartCount?: number;
  onOpenCart?: () => void;
  onReplayIntro?: (origin: { x: number; y: number }) => void;
  conversationState?: GenieConversationState | null;
}

export function ChatWindow({
  messages,
  isLoading,
  streamingMessageId = null,
  error = null,
  onSend,
  onAddDish,
  comparedItems = [],
  onToggleCompare,
  onRemoveCompare,
  onClearCompare,
  onAskFollowUp,
  onConfirmPreview,
  onCancelPreview,
  onAdvanceOrder,
  onRefreshOrder,
  updatingOrderId = null,
  addingDishId = null,
  confirmSubmitting = false,
  confirmError = null,
  token = null,
  user = null,
  userSummary,
  greetingName = null,
  cartCount = 0,
  onOpenCart,
  onReplayIntro,
  conversationState = null,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const comparedDishIds = new Set(comparedItems.map((i) => i.dish.id));
  const firstName = greetingName?.trim().split(/\s+/)[0] || null;
  const voice = useVoiceAssistant();

  const lastAssistantMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i];
    }
    return undefined;
  }, [messages]);

  const contextualActions = useMemo(
    () =>
      getContextualQuickActions({
        lastAssistantMessage,
        conversationState,
        cartItemCount: cartCount,
      }),
    [lastAssistantMessage, conversationState, cartCount],
  );

  // Auto-read completed Genie replies ONLY when user explicitly opted into autoSpeak.
  useEffect(() => {
    if (!voice.autoSpeak || !voice.synthesisSupported || isLoading || streamingMessageId) return;
    if (!lastAssistantMessage || lastAssistantMessage.error) return;
    if (lastSpokenIdRef.current === lastAssistantMessage.id) return;
    lastSpokenIdRef.current = lastAssistantMessage.id;
    voice.speakMessage(lastAssistantMessage.id, lastAssistantMessage.content);
  }, [voice, lastAssistantMessage, isLoading, streamingMessageId]);

  useEffect(() => {
    if (messages.length === 0 && !isLoading) {
      scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  return (
    <section className="flex h-full min-h-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <header className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-[var(--border)] bg-white px-3 py-2.5 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            aria-label="Back to home"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-[#f2ece4] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <img
            src="/images/brand/genie-avatar.svg"
            alt="Tadka AI avatar"
            width={36}
            height={36}
            className="h-8 w-8 shrink-0 rounded-full shadow-xs sm:h-9 sm:w-9"
          />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-[var(--ink)]">
              {firstName ? `Hi ${firstName}! · Tadka` : "Tadka Food Concierge"}
            </h1>
            <p className="hidden truncate text-[11px] text-[var(--muted)] sm:block">
              {userSummary ?? "Diet, allergen, budget & confirmation checks enforced on server"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {voice.synthesisSupported && (
            <button
              type="button"
              aria-pressed={voice.autoSpeak}
              aria-label={voice.autoSpeak ? "Disable automatic read-aloud" : "Enable automatic read-aloud"}
              title={voice.autoSpeak ? "Auto read-aloud ON" : "Auto read-aloud OFF"}
              onClick={() => voice.setAutoSpeak(!voice.autoSpeak)}
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
                voice.autoSpeak
                  ? "border-purple-300 bg-purple-50 text-purple-700"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              }`}
            >
              {voice.autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          )}
          {onReplayIntro && (
            <button
              type="button"
              aria-label="Replay Tadka intro animation"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onReplayIntro({
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                });
              }}
              className="hidden h-8 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] sm:inline-flex"
            >
              <Sparkles className="h-3 w-3 text-[var(--accent)]" />
              Replay intro
            </button>
          )}
          {conversationState && (
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold sm:px-2.5 sm:py-1 sm:text-[11px] ${
                PHASE_BADGE[conversationState.phase].cls
              }`}
            >
              {PHASE_BADGE[conversationState.phase].label}
            </span>
          )}
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-3 py-3 sm:space-y-5 sm:px-6 sm:py-5">
        {messages.length === 0 ? (
          <GenieWelcomeHub
            token={token}
            user={user}
            onSend={onSend}
            onAddDish={onAddDish}
            addingDishId={addingDishId}
          />
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              streaming={streamingMessageId === msg.id}
              onAddDish={onAddDish}
              onCompareDish={onToggleCompare}
              comparedDishIds={comparedDishIds}
              onAskFollowUp={onAskFollowUp}
              onConfirmPreview={onConfirmPreview}
              onCancelPreview={onCancelPreview}
              onAdvanceOrder={onAdvanceOrder}
              onRefreshOrder={onRefreshOrder}
              updatingOrderId={updatingOrderId}
              userProfile={user?.profile ?? null}
              addingDishId={addingDishId}
              confirmSubmitting={confirmSubmitting}
              confirmError={confirmError}
              synthesisSupported={voice.synthesisSupported}
              isSpeaking={voice.speakingMessageId === msg.id}
              isSpeechPaused={voice.isPaused}
              onSpeak={() => voice.speakMessage(msg.id, msg.content)}
              onTogglePauseSpeech={voice.togglePauseSpeech}
              onStopSpeech={voice.stopSpeaking}
            />
          ))
        )}

        {isLoading && !streamingMessageId && (
          <div className="flex items-center gap-3">
            <img
              src="/images/brand/genie-avatar.svg"
              alt="Tadka AI"
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-full"
            />
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
                <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
                <span className="typing-dot h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              <span>Checking live MCP tools…</span>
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

      <div className="safe-bottom space-y-2 rounded-b-2xl border-t border-[var(--border)] bg-white px-3 pt-2.5 sm:px-4 sm:pt-3">
        {comparedItems.length > 0 && onRemoveCompare && onClearCompare && (
          <CompareTray
            items={comparedItems}
            onRemove={onRemoveCompare}
            onClear={onClearCompare}
            onAddDish={onAddDish}
            addingDishId={addingDishId}
            onAskCompare={(dishes) =>
              onSend(
                `Compare ${dishes.map((d) => `${d.name} (${d.id})`).join(" vs ")} and recommend the best fit for my profile.`,
              )
            }
          />
        )}
        {messages.length > 0 && !isLoading && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {contextualActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => onSend(action.prompt)}
                className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/65 hover:text-[var(--accent-text)]"
              >
                {action.label}
              </button>
            ))}
            {conversationState?.phase === "discovery" && (
              <>
                <span className="mx-0.5 h-4 w-px shrink-0 bg-[var(--border)]" aria-hidden="true" />
                {(
                  [
                    { label: "₹200", prompt: "Keep my options under ₹200 from open restaurants near me." },
                    { label: "₹300", prompt: "Keep my options under ₹300 from open restaurants near me." },
                    { label: "₹500", prompt: "Keep my options under ₹500 from open restaurants near me." },
                    { label: "Mild", prompt: "Show mild options only (spice level 0 to 2) matching my profile." },
                    { label: "Medium", prompt: "Show medium-spice options (spice level 2 to 3) matching my profile." },
                    { label: "Fiery", prompt: "Show spicy options (spice level 4 to 5) matching my profile." },
                  ] as const
                ).map((dial) => (
                  <button
                    key={dial.label}
                    type="button"
                    onClick={() => onSend(dial.prompt)}
                    className="shrink-0 whitespace-nowrap rounded-full border border-orange-200/80 bg-[#fff8f1] px-2.5 py-1 text-[10px] font-bold text-[var(--accent-text)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    {dial.label}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <ChatInput
          disabled={isLoading}
          onSend={onSend}
          onOpenCart={onOpenCart}
          cartCount={cartCount}
          voice={voice}
        />
        <p className="text-center text-[10px] text-[var(--muted)]">
          Empty allergen lists indicate no listed dataset allergens — not certified freedom from
          cross-contact.
        </p>
      </div>
    </section>
  );
}
