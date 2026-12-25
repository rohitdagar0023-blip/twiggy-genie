"use client";

import { AlertCircle, User } from "lucide-react";
import type { ChatMessageItem, Dish, OrderPreviewResponse } from "@/lib/types";
import { CheckoutPreview } from "./CheckoutPreview";
import { FoodCard } from "./FoodCard";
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
  addingDishId?: string | null;
  confirmSubmitting?: boolean;
  confirmError?: string | null;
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
  addingDishId = null,
  confirmSubmitting = false,
  confirmError = null,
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
      message.preview,
  );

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
            alt="Genie AI"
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

        <span className="block px-1 text-[10px] font-medium text-[var(--muted)]">
          {timeLabel}
        </span>
      </div>
    </div>
  );
}
