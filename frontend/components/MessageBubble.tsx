"use client";

import { AlertCircle, Sparkles, User } from "lucide-react";
import type { ChatMessageItem, OrderPreviewResponse } from "@/lib/types";
import { CheckoutPreview } from "./CheckoutPreview";
import { FoodCard } from "./FoodCard";
import { ToolTrace } from "./ToolTrace";

interface MessageBubbleProps {
  message: ChatMessageItem;
  streaming?: boolean;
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
}

export function MessageBubble({
  message,
  streaming = false,
  onAddDish,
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

  return (
    <div className={`animate-fade-up flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${
          isUser ? "bg-[var(--ink)]" : "bg-[var(--accent)]"
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
      </div>

      <div className={`max-w-[85%] space-y-2 ${isUser ? "items-end text-right" : "items-start"}`}>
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

        {message.dishes && message.dishes.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
            {message.dishes.map((dish) => (
              <FoodCard
                key={dish.id}
                dish={dish}
                compact
                adding={addingDishId === dish.id}
                onAdd={onAddDish}
              />
            ))}
          </div>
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
