"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MessageSquarePlus,
  PanelLeft,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { CartPanel } from "@/components/CartPanel";
import { ChatWindow } from "@/components/ChatWindow";
import { GenieChatTransition } from "@/components/GenieChatTransition";
import { useGenieLaunch } from "@/components/GenieLaunchContext";
import { trackProductEvent } from "@/lib/analytics";
import {
  advanceOrderStatus,
  fetchCartSuggestions,
  fetchOrderById,
  placeOrderRequest,
  previewOrderRequest,
} from "@/lib/api";
import {
  CUISINES,
  type ChatMessageItem,
  type ChatThread,
  type Dish,
  type DishRecommendation,
  type GenieConversationState,
  type OrderPreviewResponse,
  type OrderResponse,
  type RecommendedDishItem,
  type RestaurantSummary,
  type ToolTraceEntry,
} from "@/lib/types";
import type { ComparableDishItem } from "@/components/CompareTray";

type NdjsonEvent =
  | { type: "meta"; threadId: string; discoveredTools: string[] }
  | { type: "tool_start"; trace: ToolTraceEntry }
  | { type: "tool_end"; trace: ToolTraceEntry; cartUpdated?: boolean }
  | { type: "tool_error"; trace: ToolTraceEntry }
  | { type: "text_delta"; text: string }
  | { type: "preview"; preview: OrderPreviewResponse }
  | { type: "order"; order: OrderResponse }
  | { type: "restaurants"; restaurants: RestaurantSummary[] }
  | { type: "dishes"; dishes: Dish[] }
  | { type: "recommendations"; recommendations: DishRecommendation[] }
  | { type: "state"; state: GenieConversationState }
  | { type: "error"; message: string }
  | { type: "done"; message: ChatMessageItem };

function GenieChatWorkspace() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q")?.trim() ?? "";
  const autoSentRef = useRef<string>("");
  const { launchGenie, lastLaunchId } = useGenieLaunch();

  const {
    token,
    user,
    cart,
    cartLoading,
    cartError,
    addToCart,
    updateCartQty,
    removeFromCart,
    refreshCart,
  } = useAuth();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>("");
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [sending, setSending] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [comparedItems, setComparedItems] = useState<ComparableDishItem[]>([]);
  const [suggestions, setSuggestions] = useState<RecommendedDishItem[]>([]);
  const [budgetRemaining, setBudgetRemaining] = useState<number | null>(null);
  const [addingSuggestionId, setAddingSuggestionId] = useState<string | null>(null);

  const [preview, setPreview] = useState<OrderPreviewResponse | null>(null);
  const [conversationState, setConversationState] =
    useState<GenieConversationState | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const loadThreads = useCallback(async () => {
    if (!user) {
      setThreads([]);
      setActiveThreadId("");
      return;
    }
    try {
      const resp = await fetch("/api/conversations", { cache: "no-store" });
      if (!resp.ok) return;
      const data = (await resp.json()) as { threads: ChatThread[] };
      setThreads(data.threads);
      if (data.threads.length > 0 && !activeThreadId && !initialQuery) {
        setActiveThreadId(data.threads[0].id);
      }
    } catch {
      // ignore transient load failure
    }
  }, [user, activeThreadId, initialQuery]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  // Load optional safe "Complement Your Cart" suggestions whenever cart updates.
  useEffect(() => {
    if (!token || cart.item_count === 0) {
      setSuggestions([]);
      setBudgetRemaining(null);
      return;
    }
    let cancelled = false;
    fetchCartSuggestions(token, 3)
      .then((res) => {
        if (cancelled) return;
        setSuggestions(res.items);
        setBudgetRemaining(res.budget_remaining_inr);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, cart.cart_version, cart.item_count]);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;

  const updateThreadMessages = useCallback(
    (threadId: string, updater: (msgs: ChatMessageItem[]) => ChatMessageItem[]) => {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId ? { ...t, messages: updater(t.messages) } : t,
        ),
      );
    },
    [],
  );

  const ensureThread = useCallback(
    async (firstText?: string, forceNew = false): Promise<string> => {
      if (activeThread && !forceNew) return activeThread.id;
      const resp = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: firstText ? firstText.slice(0, 40) : "New conversation" }),
      });
      if (!resp.ok) {
        throw new Error("Please log in to start a Genie conversation.");
      }
      const data = (await resp.json()) as { thread: ChatThread };
      setThreads((prev) => [data.thread, ...prev]);
      setActiveThreadId(data.thread.id);
      return data.thread.id;
    },
    [activeThread],
  );

  const handleNewThread = async () => {
    setChatError(null);
    setMobileHistoryOpen(false);
    if (!user) return;
    try {
      const resp = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New conversation" }),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { thread: ChatThread };
      setThreads((prev) => [data.thread, ...prev]);
      setActiveThreadId(data.thread.id);
    } catch {
      setChatError("Could not create a new conversation.");
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await fetch(`/api/conversations/${encodeURIComponent(threadId)}`, {
        method: "DELETE",
      });
    } finally {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId);
        if (threadId === activeThreadId) {
          setActiveThreadId(next[0]?.id ?? "");
        }
        return next;
      });
    }
  };

  const handleSend = useCallback(
    async (text: string, forceNewThread = false) => {
      if (sending) return;
      if (!user) {
        setChatError("Please log in first so Genie can connect securely to your MCP session.");
        return;
      }

      setChatError(null);
      let threadId: string;
      try {
        threadId = await ensureThread(text, forceNewThread);
      } catch (err) {
        setChatError(err instanceof Error ? err.message : "Could not start conversation.");
        return;
      }

      const userMsg: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };
      const assistantId = crypto.randomUUID();
      const assistantMsg: ChatMessageItem = {
        id: assistantId,
        role: "assistant",
        content: "",
        timestamp: new Date().toISOString(),
        toolTraces: [],
      };

      updateThreadMessages(threadId, (msgs) => [...msgs, userMsg, assistantMsg]);
      setSending(true);
      setStreamingMsgId(assistantId);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            threadId,
            message: text,
            selectedDishIds: comparedItems.map((i) => i.dish.id),
          }),
        });

        if (!response.ok || !response.body) {
          let errorMsg = `Chat request failed (HTTP ${response.status})`;
          try {
            const data = (await response.json()) as { error?: string };
            if (data.error) errorMsg = data.error;
          } catch {
            // keep fallback
          }
          throw new Error(errorMsg);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const event = JSON.parse(trimmed) as NdjsonEvent;

            if (event.type === "tool_start") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId
                    ? { ...m, toolTraces: [...(m.toolTraces ?? []), event.trace] }
                    : m,
                ),
              );
            } else if (event.type === "tool_end" || event.type === "tool_error") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        toolTraces: (m.toolTraces ?? []).map((tr) =>
                          tr.id === event.trace.id ? event.trace : tr,
                        ),
                      }
                    : m,
                ),
              );
              if (event.type === "tool_end" && event.cartUpdated) {
                void refreshCart();
              }
            } else if (event.type === "text_delta") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: m.content + event.text }
                    : m,
                ),
              );
            } else if (event.type === "restaurants") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId
                    ? { ...m, restaurants: event.restaurants }
                    : m,
                ),
              );
            } else if (event.type === "recommendations") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId
                    ? { ...m, recommendations: event.recommendations }
                    : m,
                ),
              );
            } else if (event.type === "state") {
              setConversationState(event.state);
            } else if (event.type === "dishes") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId ? { ...m, dishes: event.dishes } : m,
                ),
              );
            } else if (event.type === "preview") {
              setPreview(event.preview);
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId ? { ...m, preview: event.preview } : m,
                ),
              );
            } else if (event.type === "order") {
              setPreview(null);
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId ? { ...m, order: event.order } : m,
                ),
              );
            } else if (event.type === "error") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) =>
                  m.id === assistantId ? { ...m, error: event.message } : m,
                ),
              );
            } else if (event.type === "done") {
              updateThreadMessages(threadId, (msgs) =>
                msgs.map((m) => (m.id === assistantId ? event.message : m)),
              );
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to reach Genie AI.";
        updateThreadMessages(threadId, (msgs) =>
          msgs.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: m.content || "I couldn't complete this request right now.",
                  error: msg,
                }
              : m,
          ),
        );
      } finally {
        setSending(false);
        setStreamingMsgId(null);
      }
    },
    [sending, user, comparedItems, ensureThread, updateThreadMessages, refreshCart],
  );

  const handleToggleCompare = useCallback((dish: Dish, reasons?: string[]) => {
    setComparedItems((prev) => {
      if (prev.some((i) => i.dish.id === dish.id)) {
        return prev.filter((i) => i.dish.id !== dish.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), { dish, reasons }];
      }
      return [...prev, { dish, reasons }];
    });
  }, []);

  const handleAskFollowUp = useCallback(
    (dish: Dish) => {
      void handleSend(
        `Tell me more about ${dish.name} (${dish.id}) from ${dish.restaurant_name} and whether there is a milder or similar alternative.`,
      );
    },
    [handleSend],
  );

  // Auto-send prompt passed from Homepage Hero Search (/chat?q=...) once per query.
  useEffect(() => {
    if (!initialQuery || !user || sending || autoSentRef.current === initialQuery) return;
    autoSentRef.current = initialQuery;
    void handleSend(initialQuery, true);
  }, [initialQuery, user, sending, handleSend]);

  const handleAddDish = async (dishId: string) => {
    setAddingDishId(dishId);
    try {
      await addToCart(dishId, 1);
      setPreview(null);
      trackProductEvent(token, "recommendation_clicked", { dish_id: dishId }, "chat");
    } finally {
      setAddingDishId(null);
    }
  };

  const handleAddSuggestion = async (item: RecommendedDishItem) => {
    setAddingSuggestionId(item.dish.id);
    try {
      await addToCart(item.dish.id, 1);
      setPreview(null);
      trackProductEvent(
        token,
        "addon_accepted",
        {
          dish_id: item.dish.id,
          restaurant_id: item.dish.restaurant_id,
          price_inr: item.dish.price,
        },
        "chat",
      );
    } finally {
      setAddingSuggestionId(null);
    }
  };

  const handlePreviewOrder = async () => {
    if (!token) return;
    setPreviewLoading(true);
    setConfirmError(null);
    setChatError(null);
    try {
      const threadId = await ensureThread("Order preview");
      const nextPreview = await previewOrderRequest(token);
      setPreview(nextPreview);
      const msg: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `Here is your verified order preview from ${nextPreview.restaurant_name}. Please review all charges and confirm before placing.`,
        timestamp: new Date().toISOString(),
        toolTraces: [
          {
            id: crypto.randomUUID(),
            name: "preview_order",
            status: "done",
            outputSummary: `Total ₹${nextPreview.total_amount} · ETA ${nextPreview.eta_minutes}m`,
          },
        ],
        preview: nextPreview,
      };
      updateThreadMessages(threadId, (msgs) => [...msgs, msg]);
      setMobileCartOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not preview order.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmPreview = async (opts: {
    confirmed: boolean;
    secondConfirmed: boolean;
    budgetOverrideApproved: boolean;
    preview: OrderPreviewResponse;
  }) => {
    if (!token) return;
    setConfirmSubmitting(true);
    setConfirmError(null);
    try {
      const order = await placeOrderRequest(token, {
        confirmation_token: opts.preview.confirmation_token,
        confirmed: opts.confirmed,
        second_confirmed: opts.secondConfirmed,
        budget_override_approved: opts.budgetOverrideApproved,
      });
      setPreview(null);
      await refreshCart();
      const threadId = await ensureThread(`Order ${order.restaurant_name}`);
      const orderMsg: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `Order placed at ${order.restaurant_name}! Track live progress right here below.`,
        timestamp: new Date().toISOString(),
        toolTraces: [
          {
            id: crypto.randomUUID(),
            name: "place_order",
            status: "done",
            outputSummary: `Order #${order.id.slice(0, 8)} · ${order.status}`,
          },
        ],
        order,
      };
      updateThreadMessages(threadId, (msgs) => [...msgs, orderMsg]);
      setConversationState((prev) =>
        prev
          ? {
              ...prev,
              phase: "post_order",
              cartItemCount: 0,
              cartSubtotal: 0,
              awaitingConfirmation: false,
              previewTotal: null,
            }
          : prev,
      );
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : "Order placement failed.");
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const replaceOrderInThreads = useCallback((updated: OrderResponse) => {
    setThreads((prev) =>
      prev.map((t) => ({
        ...t,
        messages: t.messages.map((m) =>
          m.order?.id === updated.id ? { ...m, order: updated } : m,
        ),
      })),
    );
  }, []);

  const handleAdvanceOrder = async (orderId: string) => {
    if (!token) return;
    setUpdatingOrderId(orderId);
    setChatError(null);
    try {
      const updated = await advanceOrderStatus(token, orderId);
      replaceOrderInThreads(updated);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not advance order status.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleRefreshOrder = async (orderId: string) => {
    if (!token) return;
    setUpdatingOrderId(orderId);
    setChatError(null);
    try {
      const updated = await fetchOrderById(token, orderId, true);
      replaceOrderInThreads(updated);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not refresh order status.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const renderHistoryContent = (onClose?: () => void) => (
    <div className="flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3.5">
        <h2 className="text-sm font-bold text-[var(--ink)]">Conversations</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!user}
            onClick={() => void handleNewThread()}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] transition hover:bg-orange-200/60 disabled:opacity-40"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New
          </button>
          {onClose && (
            <button
              type="button"
              aria-label="Close chats"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-[#f2ece4] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
        {!user ? (
          <p className="p-2 text-xs text-[var(--muted)]">
            Log in to save private, multi-turn conversations isolated to your account.
          </p>
        ) : threads.length === 0 ? (
          <p className="p-2 text-xs text-[var(--muted)]">
            Start a message to create your first saved conversation.
          </p>
        ) : (
          threads.map((thread) => {
            const active = thread.id === activeThread?.id;
            return (
              <div
                key={thread.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                  active
                    ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                    : "text-[var(--muted)] hover:bg-[#f5efe8] hover:text-[var(--ink)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    setMobileHistoryOpen(false);
                  }}
                  className="min-w-0 flex-1 truncate text-left"
                >
                  {thread.title}
                </button>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={() => void handleDeleteThread(thread.id)}
                  className="opacity-0 transition group-hover:opacity-100 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="space-y-2 border-t border-[var(--border)] p-3 text-xs">
        <div>
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Explore Categories
          </p>
          <div className="flex flex-wrap gap-1 px-1">
            {CUISINES.slice(0, 6).map((cuisine) => (
              <Link
                key={cuisine}
                href={`/restaurants?cuisine=${encodeURIComponent(cuisine)}`}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
              >
                {cuisine}
              </Link>
            ))}
          </div>
        </div>
        <div className="space-y-0.5 border-t border-[var(--border)] pt-2">
          <Link
            href="/onboarding"
            className="block rounded-xl px-2.5 py-1.5 font-medium text-[var(--muted)] transition hover:bg-[#f5efe8] hover:text-[var(--ink)]"
          >
            Saved preferences →
          </Link>
          <Link
            href="/restaurants"
            className="block rounded-xl px-2.5 py-1.5 font-medium text-[var(--muted)] transition hover:bg-[#f5efe8] hover:text-[var(--ink)]"
          >
            Discover restaurants →
          </Link>
          <Link
            href="/orders"
            className="block rounded-xl px-2.5 py-1.5 font-medium text-[var(--muted)] transition hover:bg-[#f5efe8] hover:text-[var(--ink)]"
          >
            Order history →
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <GenieChatTransition transitionKey={`chat-${lastLaunchId}`}>
    <main className="mx-auto max-w-7xl px-2.5 py-2.5 sm:px-6 sm:py-4 lg:py-6">
      <div className="mb-2.5 flex items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileHistoryOpen(true)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] shadow-xs"
        >
          <PanelLeft className="h-4 w-4" />
          Chats
        </button>
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs"
        >
          <ShoppingBag className="h-4 w-4" />
          Cart ({cart.item_count})
          {cart.subtotal_amount > 0 ? ` · ₹${cart.subtotal_amount}` : ""}
        </button>
      </div>

      <div className="grid h-[calc(100dvh-15rem)] min-h-[400px] grid-cols-1 gap-4 lg:h-[calc(100dvh-6rem)] lg:grid-cols-[220px_minmax(0,1fr)_280px] xl:grid-cols-[250px_minmax(0,1fr)_310px]">
        <div className="hidden h-full min-h-0 lg:block">{renderHistoryContent()}</div>

        <div className="h-full min-h-0">
          <ChatWindow
            messages={activeThread?.messages ?? []}
            isLoading={sending}
            streamingMessageId={streamingMsgId}
            error={chatError}
            onSend={(text) => void handleSend(text)}
            onAddDish={handleAddDish}
            comparedItems={comparedItems}
            onToggleCompare={handleToggleCompare}
            onRemoveCompare={(id) =>
              setComparedItems((prev) => prev.filter((i) => i.dish.id !== id))
            }
            onClearCompare={() => setComparedItems([])}
            onAskFollowUp={handleAskFollowUp}
            onConfirmPreview={handleConfirmPreview}
            onCancelPreview={() => setPreview(null)}
            onAdvanceOrder={handleAdvanceOrder}
            onRefreshOrder={handleRefreshOrder}
            updatingOrderId={updatingOrderId}
            addingDishId={addingDishId}
            confirmSubmitting={confirmSubmitting}
            confirmError={confirmError}
            conversationState={conversationState}
            token={token}
            user={user}
            greetingName={user?.full_name ?? null}
            cartCount={cart.item_count}
            onOpenCart={() => setMobileCartOpen(true)}
            onReplayIntro={(origin) => launchGenie({ origin })}
            userSummary={
              user
                ? `${user.profile.city} · ${user.profile.diet} · Allergens: ${
                    user.profile.allergens.length ? user.profile.allergens.join(", ") : "none"
                  }`
                : "Log in to connect Gemini to your authenticated MCP session"
            }
          />
        </div>

        <div className="hidden h-full min-h-0 lg:block">
          <CartPanel
            cart={cart}
            preview={preview}
            loading={cartLoading}
            error={cartError}
            isAuthenticated={Boolean(user)}
            onUpdateQty={(id, qty) => void updateCartQty(id, qty)}
            onRemove={(id) => void removeFromCart(id)}
            onPreviewOrder={() => void handlePreviewOrder()}
            previewLoading={previewLoading}
            suggestions={suggestions}
            budgetRemaining={budgetRemaining}
            addingSuggestionId={addingSuggestionId}
            onAddSuggestion={(item) => void handleAddSuggestion(item)}
          />
        </div>
      </div>

      {mobileHistoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversation history"
          className="fixed inset-0 z-50 flex bg-black/40 lg:hidden"
        >
          <div className="h-full w-72 max-w-[85vw] bg-[var(--bg)] p-3">
            {renderHistoryContent(() => setMobileHistoryOpen(false))}
          </div>
          <div className="flex-1" onClick={() => setMobileHistoryOpen(false)} />
        </div>
      )}

      {mobileCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live cart drawer"
          className="fixed inset-0 z-50 flex justify-end bg-black/40 lg:hidden"
        >
          <div className="flex-1" onClick={() => setMobileCartOpen(false)} />
          <div className="h-full w-80 max-w-[92vw] bg-[var(--bg)] p-3">
            <CartPanel
              cart={cart}
              preview={preview}
              loading={cartLoading}
              error={cartError}
              isAuthenticated={Boolean(user)}
              onUpdateQty={(id, qty) => void updateCartQty(id, qty)}
              onRemove={(id) => void removeFromCart(id)}
              onPreviewOrder={() => void handlePreviewOrder()}
              previewLoading={previewLoading}
              suggestions={suggestions}
              budgetRemaining={budgetRemaining}
              addingSuggestionId={addingSuggestionId}
              onAddSuggestion={(item) => void handleAddSuggestion(item)}
              onClose={() => setMobileCartOpen(false)}
            />
          </div>
        </div>
      )}
    </main>
    </GenieChatTransition>
  );
}

export default function GenieChatPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="h-[580px] animate-pulse rounded-3xl border border-[var(--border)] bg-white/70" />
        </main>
      }
    >
      <GenieChatWorkspace />
    </Suspense>
  );
}
