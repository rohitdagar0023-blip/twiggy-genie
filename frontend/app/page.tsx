"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquarePlus,
  PanelLeft,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { CartPanel } from "@/components/CartPanel";
import { ChatWindow } from "@/components/ChatWindow";
import { placeOrderRequest, previewOrderRequest } from "@/lib/api";
import type {
  ChatMessageItem,
  ChatThread,
  Dish,
  OrderPreviewResponse,
  ToolTraceEntry,
} from "@/lib/types";

type NdjsonEvent =
  | { type: "meta"; threadId: string; discoveredTools: string[] }
  | { type: "tool_start"; trace: ToolTraceEntry }
  | { type: "tool_end"; trace: ToolTraceEntry; cartUpdated?: boolean }
  | { type: "tool_error"; trace: ToolTraceEntry }
  | { type: "text_delta"; text: string }
  | { type: "preview"; preview: OrderPreviewResponse }
  | { type: "dishes"; dishes: Dish[] }
  | { type: "error"; message: string }
  | { type: "done"; message: ChatMessageItem };

export default function GenieChatPage() {
  const router = useRouter();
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

  const [preview, setPreview] = useState<OrderPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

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
      if (data.threads.length > 0 && !activeThreadId) {
        setActiveThreadId(data.threads[0].id);
      }
    } catch {
      // ignore transient load failure
    }
  }, [user, activeThreadId]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;

  const updateThreadMessages = (
    threadId: string,
    updater: (msgs: ChatMessageItem[]) => ChatMessageItem[],
  ) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId ? { ...t, messages: updater(t.messages) } : t,
      ),
    );
  };

  const ensureThread = async (firstText?: string): Promise<string> => {
    if (activeThread) return activeThread.id;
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
  };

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

  const handleSend = async (text: string) => {
    if (sending) return;
    if (!user) {
      setChatError("Please log in first so Genie can connect securely to your MCP session.");
      return;
    }

    setChatError(null);
    let threadId: string;
    try {
      threadId = await ensureThread(text);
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
        body: JSON.stringify({ threadId, message: text }),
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
  };

  const handleAddDish = async (dishId: string) => {
    setAddingDishId(dishId);
    try {
      await addToCart(dishId, 1);
      setPreview(null);
    } finally {
      setAddingDishId(null);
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
      router.push(`/orders/${order.id}`);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : "Order placement failed.");
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const historyContent = (
    <div className="flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
        <h2 className="text-sm font-bold text-[var(--ink)]">Conversations</h2>
        <button
          type="button"
          disabled={!user}
          onClick={() => void handleNewThread()}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] transition hover:bg-orange-200/60 disabled:opacity-40"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          New
        </button>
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

      <div className="space-y-1 border-t border-[var(--border)] p-3 text-xs">
        <Link
          href="/restaurants"
          className="block rounded-xl px-3 py-2 font-medium text-[var(--muted)] transition hover:bg-[#f5efe8] hover:text-[var(--ink)]"
        >
          Discover restaurants →
        </Link>
        <Link
          href="/orders"
          className="block rounded-xl px-3 py-2 font-medium text-[var(--muted)] transition hover:bg-[#f5efe8] hover:text-[var(--ink)]"
        >
          Order history →
        </Link>
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:py-6">
      <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileHistoryOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)]"
        >
          <PanelLeft className="h-4 w-4" />
          Chats
        </button>
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white"
        >
          <ShoppingBag className="h-4 w-4" />
          Cart ({cart.item_count})
        </button>
      </div>

      <div className="grid h-[calc(100vh-11rem)] min-h-[580px] grid-cols-1 gap-4 lg:h-[calc(100vh-7.5rem)] lg:grid-cols-[250px_minmax(0,1fr)_310px]">
        <div className="hidden h-full min-h-0 lg:block">{historyContent}</div>

        <div className="h-full min-h-0">
          <ChatWindow
            messages={activeThread?.messages ?? []}
            isLoading={sending}
            streamingMessageId={streamingMsgId}
            error={chatError}
            onSend={(text) => void handleSend(text)}
            onAddDish={handleAddDish}
            onConfirmPreview={handleConfirmPreview}
            onCancelPreview={() => setPreview(null)}
            addingDishId={addingDishId}
            confirmSubmitting={confirmSubmitting}
            confirmError={confirmError}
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
          />
        </div>
      </div>

      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/40 lg:hidden">
          <div className="relative h-full w-72 max-w-[85vw] bg-[var(--bg)] p-3">
            <button
              type="button"
              aria-label="Close chats"
              onClick={() => setMobileHistoryOpen(false)}
              className="absolute right-5 top-5 z-10 rounded-lg p-1 text-[var(--muted)]"
            >
              <X className="h-4 w-4" />
            </button>
            {historyContent}
          </div>
          <div className="flex-1" onClick={() => setMobileHistoryOpen(false)} />
        </div>
      )}

      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 lg:hidden">
          <div className="flex-1" onClick={() => setMobileCartOpen(false)} />
          <div className="relative h-full w-80 max-w-[90vw] bg-[var(--bg)] p-3">
            <button
              type="button"
              aria-label="Close cart"
              onClick={() => setMobileCartOpen(false)}
              className="absolute right-5 top-5 z-10 rounded-lg p-1 text-[var(--muted)]"
            >
              <X className="h-4 w-4" />
            </button>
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
            />
          </div>
        </div>
      )}
    </main>
  );
}
