"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  AlertCircle,
  ExternalLink,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  User,
  Volume2,
} from "lucide-react";
import type {
  ChatMessageItem,
  Dish,
  OrderPreviewResponse,
  UserMe,
} from "@/lib/types";
import { CheckoutPreview } from "./CheckoutPreview";
import { FoodCard } from "./FoodCard";
import { OrderTracker } from "./OrderTracker";
import { RestaurantCard } from "./RestaurantCard";
import { ToolTrace } from "./ToolTrace";

interface MessageBubbleProps {
  message: ChatMessageItem;
  streaming?: boolean;
  onAddDish?: (dishId: string) => Promise<void> | void;
  onCompareDish?: (dish: Dish, reasons?: string[]) => void;
  comparedDishIds?: Set<string>;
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
  userProfile?: UserMe["profile"] | null;
  addingDishId?: string | null;
  confirmSubmitting?: boolean;
  confirmError?: string | null;
  synthesisSupported?: boolean;
  isSpeaking?: boolean;
  isSpeechPaused?: boolean;
  onSpeak?: () => void;
  onTogglePauseSpeech?: () => void;
  onStopSpeech?: () => void;
}

export function MessageBubble({
  message,
  streaming = false,
  onAddDish,
  onCompareDish,
  comparedDishIds,
  onAskFollowUp,
  onConfirmPreview,
  onCancelPreview,
  onAdvanceOrder,
  onRefreshOrder,
  updatingOrderId = null,
  userProfile = null,
  addingDishId = null,
  confirmSubmitting = false,
  confirmError = null,
  synthesisSupported = false,
  isSpeaking = false,
  isSpeechPaused = false,
  onSpeak,
  onTogglePauseSpeech,
  onStopSpeech,
}: MessageBubbleProps) {
  const isUser = message.role === "user";
  const timeLabel = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const hasRichCards = Boolean(
    (message.restaurants && message.restaurants.length > 0) ||
      (message.recommendations && message.recommendations.length > 0) ||
      (message.dishes && message.dishes.length > 0) ||
      message.preview ||
      message.order,
  );
  const injectionCount =
    message.restaurants?.filter((r) => r.injection_detected).length ?? 0;
  const showSafetyStrip = Boolean(
    !isUser &&
      userProfile &&
      ((message.restaurants && message.restaurants.length > 0) ||
        (message.recommendations && message.recommendations.length > 0) ||
        (message.dishes && message.dishes.length > 0)),
  );
  const isOrderActive = Boolean(
    message.order &&
      message.order.status !== "DELIVERED" &&
      message.order.status !== "CANCELLED",
  );
  const trackedOrderId = message.order?.id ?? null;

  useEffect(() => {
    if (!isOrderActive || !trackedOrderId || !onRefreshOrder) return;
    const tick = () => {
      if (document.visibilityState === "visible") {
        void onRefreshOrder(trackedOrderId);
      }
    };
    const id = window.setInterval(tick, 8000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void onRefreshOrder(trackedOrderId);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isOrderActive, trackedOrderId, onRefreshOrder]);

  return (
    <div className={`animate-fade-up flex gap-2 sm:gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-white sm:h-8 sm:w-8 ${
          isUser ? "bg-[var(--ink)]" : "bg-[var(--accent)]"
        }`}
      >
        {isUser ? (
          <User className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        ) : (
          <img
            src="/images/brand/genie-avatar.svg"
            alt="Tadka AI"
            width={32}
            height={32}
            className="h-7 w-7 object-cover sm:h-8 sm:w-8"
          />
        )}
      </div>

      <div
        className={`min-w-0 space-y-2 ${
          isUser
            ? "max-w-[85%] items-end text-right"
            : hasRichCards
              ? "flex-1 items-start sm:max-w-[92%]"
              : "max-w-[88%] items-start sm:max-w-[85%]"
        }`}
      >
        {!isUser && message.toolTraces && message.toolTraces.length > 0 && (
          <ToolTrace traces={message.toolTraces} />
        )}

        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
            isUser
              ? "rounded-tr-sm bg-[var(--ink)] text-white"
              : "rounded-tl-sm border border-[var(--border)] bg-white text-[var(--ink)] shadow-sm"
          }`}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
          {streaming && (
            <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded bg-[var(--accent)] align-middle" />
          )}
        </div>

        {message.error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{message.error}</span>
          </div>
        )}

        {showSafetyStrip && userProfile && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5 text-left">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3 w-3" />
              {userProfile.diet.toUpperCase()} enforced
            </span>
            {userProfile.allergens.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                Blocked: {userProfile.allergens.join(", ")}
              </span>
            )}
            {userProfile.default_budget !== null && (
              <span className="rounded-full border border-[var(--border)] bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--muted)] tabular-nums">
                Budget ₹{userProfile.default_budget}
              </span>
            )}
            {injectionCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                <ShieldAlert className="h-3 w-3" />
                {injectionCount} prompt injection{injectionCount > 1 ? "s" : ""} detected &amp; ignored
              </span>
            )}
          </div>
        )}

        {message.restaurants && message.restaurants.length > 0 && (
          <div className="space-y-1.5 text-left">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Restaurants from search_restaurants
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {message.restaurants.map((restaurant) => (
                <RestaurantCard key={restaurant.id} restaurant={restaurant} />
              ))}
            </div>
          </div>
        )}

        {message.recommendations && message.recommendations.length > 0 ? (
          <div className="space-y-1.5 text-left">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Verified picks from get_menu
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {message.recommendations.map((rec) => (
                <FoodCard
                  key={rec.dish.id}
                  dish={rec.dish}
                  reasons={rec.reasons}
                  showInlineReason
                  compact
                  adding={addingDishId === rec.dish.id}
                  onAdd={onAddDish}
                  onCompare={onCompareDish}
                  isComparing={comparedDishIds?.has(rec.dish.id) ?? false}
                  onAskFollowUp={onAskFollowUp}
                />
              ))}
            </div>
          </div>
        ) : (
          message.dishes &&
          message.dishes.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
              {message.dishes.map((dish) => (
                <FoodCard
                  key={dish.id}
                  dish={dish}
                  showInlineReason
                  compact
                  adding={addingDishId === dish.id}
                  onAdd={onAddDish}
                  onCompare={onCompareDish}
                  isComparing={comparedDishIds?.has(dish.id) ?? false}
                  onAskFollowUp={onAskFollowUp}
                />
              ))}
            </div>
          )
        )}

        {message.preview && onConfirmPreview && (
          <div className="text-left">
            <CheckoutPreview
              preview={message.preview}
              submitting={confirmSubmitting}
              error={confirmError}
              onConfirm={(opts) =>
                onConfirmPreview({ ...opts, preview: message.preview! })
              }
              onCancel={onCancelPreview}
            />
          </div>
        )}

        {message.order && (
          <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-[var(--surface)] p-3.5 text-left shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Live Order Tracker · #{message.order.id.slice(0, 8)}
                  </p>
                  {isOrderActive && onRefreshOrder && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                      Live tracking active
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-[var(--ink)]">
                  {message.order.restaurant_name} · ₹{message.order.total_amount}
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  {message.order.items
                    ?.map((i) => `${i.quantity}× ${i.dish_name_snapshot}`)
                    .join(", ")}
                  {message.order.eta_minutes ? ` · ETA ~${message.order.eta_minutes}m` : ""}
                </p>
              </div>
              <Link
                href={`/orders/${message.order.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              >
                Full page
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <OrderTracker status={message.order.status} />
            <div className="flex flex-wrap items-center gap-2">
              {isOrderActive && onAdvanceOrder && (
                <button
                  type="button"
                  disabled={updatingOrderId === message.order.id}
                  onClick={() => void onAdvanceOrder(message.order!.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  {updatingOrderId === message.order.id ? "Updating…" : "Advance status"}
                </button>
              )}
              {onRefreshOrder && (
                <button
                  type="button"
                  disabled={updatingOrderId === message.order.id}
                  onClick={() => void onRefreshOrder(message.order!.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[#f5efe8] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${updatingOrderId === message.order.id ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 px-1">
          <span className="text-[10px] font-medium text-[var(--muted)]">
            {timeLabel}
          </span>
          {!isUser && !streaming && synthesisSupported && onSpeak && (
            <div className="inline-flex items-center gap-1">
              {isSpeaking ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                    <Volume2 className="h-3 w-3 animate-pulse" />
                    {isSpeechPaused ? "Paused" : "Speaking"}
                  </span>
                  {onTogglePauseSpeech && (
                    <button
                      type="button"
                      aria-label={isSpeechPaused ? "Resume voice playback" : "Pause voice playback"}
                      onClick={onTogglePauseSpeech}
                      className="rounded-md p-1 text-[var(--muted)] hover:bg-[#f2ece4] hover:text-[var(--ink)]"
                    >
                      {isSpeechPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                  )}
                  {onStopSpeech && (
                    <button
                      type="button"
                      aria-label="Stop voice playback"
                      onClick={onStopSpeech}
                      className="rounded-md p-1 text-[var(--muted)] hover:bg-red-50 hover:text-red-700"
                    >
                      <Square className="h-3 w-3 fill-current" />
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  aria-label="Listen to Tadka response"
                  onClick={onSpeak}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[var(--muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                >
                  <Volume2 className="h-3 w-3" />
                  Listen
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
