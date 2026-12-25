import crypto from "crypto";
import { google } from "@ai-sdk/google";
import { stepCountIs, streamText, type ModelMessage } from "ai";
import {
  buildGenieSystemPrompt,
  canExecutePlaceOrder,
  deriveConversationState,
  isAnotherOptionRequest,
  isLessSpicyRequest,
  selectDiverseRecommendations,
} from "./genie-prompt.ts";
import { connectTwiggyMCP } from "./mcp-client.ts";
import type {
  CartResponse,
  ChatMessageItem,
  Dish,
  DishRecommendation,
  GenieConversationState,
  OrderPreviewResponse,
  OrderResponse,
  RestaurantSummary,
  ToolTraceEntry,
  UserMe,
} from "./types.ts";

export interface TokenUsageSummary {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export type GenieStreamEvent =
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
  | { type: "usage"; usage: TokenUsageSummary }
  | { type: "error"; message: string }
  | { type: "done"; message: ChatMessageItem };

function summarizeJson(value: unknown, maxLen = 120): string {
  try {
    const str = typeof value === "string" ? value : JSON.stringify(value);
    return str.length > maxLen ? `${str.slice(0, maxLen)}…` : str;
  } catch {
    return "[unserializable]";
  }
}

function extractStructuredPayload(result: unknown): Record<string, unknown> | null {
  if (!result || typeof result !== "object") return null;
  const r = result as {
    structuredContent?: Record<string, unknown>;
    content?: { type?: string; text?: string }[];
  };
  if (r.structuredContent && typeof r.structuredContent === "object") {
    return r.structuredContent;
  }
  const textPart = r.content?.find((p) => p.type === "text" && typeof p.text === "string");
  if (textPart?.text) {
    try {
      const parsed = JSON.parse(textPart.text);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function isMcpToolError(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const r = result as { isError?: boolean; content?: { type?: string; text?: string }[] };
  if (r.isError) {
    const msg = r.content?.find((p) => typeof p.text === "string")?.text;
    return msg || "MCP tool returned an error.";
  }
  return null;
}

export interface RunGenieAgentOptions {
  bearerToken: string;
  user: UserMe;
  threadId: string;
  history: ChatMessageItem[];
  latestUserText: string;
  activePreview?: OrderPreviewResponse;
  activeCart?: CartResponse | null;
  confirmationCount: number;
  selectedDishIds?: string[];
  sendEvent: (event: GenieStreamEvent) => void;
}

/**
 * Connect dynamically to Twiggy's remote /mcp server, instrument discovered tools
 * for live UI tracing and deterministic checkout confirmation gating, and run
 * Gemini multi-step tool calling via Vercel AI SDK.
 */
export async function runGenieAgent(
  opts: RunGenieAgentOptions,
): Promise<ChatMessageItem> {
  const mcp = await connectTwiggyMCP(opts.bearerToken);

  const traces: ToolTraceEntry[] = [];
  let assistantText = "";
  let previewEmitted: OrderPreviewResponse | undefined;
  let orderEmitted: OrderResponse | undefined;
  let restaurantsEmitted: RestaurantSummary[] = [];
  let dishesEmitted: Dish[] = [];
  let recommendationsEmitted: DishRecommendation[] = [];
  let latestCart: CartResponse | null = opts.activeCart ?? null;
  let orderPlacedThisTurn = false;
  let streamError: string | undefined;

  const currentState = deriveConversationState({
    user: opts.user,
    history: opts.history,
    cart: latestCart,
    activePreview: opts.activePreview,
    confirmationCount: opts.confirmationCount,
    selectedDishIds: opts.selectedDishIds,
  });
  const wantsAnother = isAnotherOptionRequest(opts.latestUserText);
  const wantsLessSpicy = isLessSpicyRequest(opts.latestUserText);
  const excludeDishIds = wantsAnother
    ? new Set([...currentState.shownDishIds, ...currentState.selectedDishIds])
    : undefined;
  const maxSpiceForTurn = wantsLessSpicy
    ? currentState.lastReferencedDish?.spice_level !== undefined
      ? Math.max(0, currentState.lastReferencedDish.spice_level - 1)
      : 1
    : undefined;

  try {
    opts.sendEvent({
      type: "meta",
      threadId: opts.threadId,
      discoveredTools: mcp.toolNames,
    });
    opts.sendEvent({
      type: "state",
      state: currentState,
    });

    const instrumentedTools: typeof mcp.tools = {};
    for (const [toolName, rawTool] of Object.entries(mcp.tools)) {
      const originalExecute = rawTool.execute;
      if (!originalExecute) {
        instrumentedTools[toolName] = rawTool;
        continue;
      }

      const wrappedExecute = async (
        input: Parameters<typeof originalExecute>[0],
        options: Parameters<typeof originalExecute>[1],
      ) => {
        const traceId = crypto.randomUUID();
        const startTrace: ToolTraceEntry = {
          id: traceId,
          name: toolName,
          status: "running",
          inputSummary: summarizeJson(input),
        };
        traces.push(startTrace);
        opts.sendEvent({ type: "tool_start", trace: startTrace });

        // Defense-in-depth gate before invoking remote place_order MCP tool.
        if (toolName === "place_order") {
          const check = canExecutePlaceOrder({
            totalAmount: opts.activePreview?.total_amount ?? 0,
            confirmationCount: opts.confirmationCount,
            latestUserText: opts.latestUserText,
            previewGeneratedThisTurn: Boolean(previewEmitted),
          });
          if (!check.allowed) {
            const errTrace: ToolTraceEntry = {
              ...startTrace,
              status: "error",
              outputSummary: check.reason,
            };
            const idx = traces.findIndex((t) => t.id === traceId);
            if (idx !== -1) traces[idx] = errTrace;
            opts.sendEvent({ type: "tool_error", trace: errTrace });
            return {
              isError: true,
              content: [{ type: "text", text: check.reason ?? "Confirmation required." }],
            } as Awaited<ReturnType<typeof originalExecute>>;
          }
        }

        try {
          const result = await originalExecute(input, options);
          const mcpErr = isMcpToolError(result);
          if (mcpErr) {
            const errTrace: ToolTraceEntry = {
              ...startTrace,
              status: "error",
              outputSummary: summarizeJson(mcpErr),
            };
            const idx = traces.findIndex((t) => t.id === traceId);
            if (idx !== -1) traces[idx] = errTrace;
            opts.sendEvent({ type: "tool_error", trace: errTrace });
            return result;
          }

          const payload = extractStructuredPayload(result);
          let outSummary = "Completed";
          let cartUpdated = false;

          if (toolName === "search_restaurants" && payload && typeof payload.total === "number") {
            if (Array.isArray(payload.items)) {
              const rawItems = payload.items as RestaurantSummary[];
              const openFirst = [...rawItems].sort(
                (a, b) => Number(b.is_currently_open) - Number(a.is_currently_open),
              );
              restaurantsEmitted = openFirst.slice(0, 4);
              if (restaurantsEmitted.length > 0) {
                opts.sendEvent({ type: "restaurants", restaurants: restaurantsEmitted });
              }
            }
            outSummary = `${payload.total} restaurant(s) found`;
          } else if (toolName === "get_menu" && payload && Array.isArray(payload.dishes)) {
            const menuDishes = payload.dishes as Dish[];
            recommendationsEmitted = selectDiverseRecommendations(menuDishes, {
              budget: opts.user.profile.default_budget,
              maxCount: 5,
              maxSpice: maxSpiceForTurn,
              excludeDishIds,
            });
            dishesEmitted = recommendationsEmitted.map((r) => r.dish);
            opts.sendEvent({ type: "recommendations", recommendations: recommendationsEmitted });
            opts.sendEvent({ type: "dishes", dishes: dishesEmitted });
            outSummary = `${menuDishes.length} safe dish(es) · ${recommendationsEmitted.length} diverse pick(s)`;
          } else if (
            (toolName === "add_to_cart" || toolName === "view_cart") &&
            payload &&
            typeof payload.item_count === "number"
          ) {
            cartUpdated = true;
            latestCart = payload as unknown as CartResponse;
            outSummary = `${payload.item_count} item(s) · ₹${String(payload.subtotal_amount ?? 0)}`;
          } else if (toolName === "preview_order" && payload && payload.confirmation_token) {
            previewEmitted = payload as unknown as OrderPreviewResponse;
            opts.sendEvent({ type: "preview", preview: previewEmitted });
            outSummary = `Total ₹${previewEmitted.total_amount} · ETA ${previewEmitted.eta_minutes}m`;
          } else if (toolName === "place_order" && payload && payload.id) {
            cartUpdated = true;
            orderPlacedThisTurn = true;
            orderEmitted = payload as unknown as OrderResponse;
            opts.sendEvent({ type: "order", order: orderEmitted });
            outSummary = `Order ${String(payload.id).slice(0, 8)} · ${String(payload.status)}`;
          } else if (toolName === "track_order" && payload && payload.status) {
            outSummary = `Status: ${String(payload.status)}`;
          } else if (toolName === "cancel_order" && payload && payload.status) {
            outSummary = `Status: ${String(payload.status)}`;
          }

          const doneTrace: ToolTraceEntry = {
            ...startTrace,
            status: "done",
            outputSummary: outSummary,
          };
          const idx = traces.findIndex((t) => t.id === traceId);
          if (idx !== -1) traces[idx] = doneTrace;
          opts.sendEvent({ type: "tool_end", trace: doneTrace, cartUpdated });
          return result;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : "Tool execution failed.";
          const errTrace: ToolTraceEntry = {
            ...startTrace,
            status: "error",
            outputSummary: summarizeJson(errMsg),
          };
          const idx = traces.findIndex((t) => t.id === traceId);
          if (idx !== -1) traces[idx] = errTrace;
          opts.sendEvent({ type: "tool_error", trace: errTrace });
          throw err;
        }
      };

      instrumentedTools[toolName] = {
        ...rawTool,
        execute: wrappedExecute as typeof originalExecute,
      };
    }

    const modelMessages: ModelMessage[] = opts.history.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY && process.env.GEMINI_API_KEY) {
      process.env.GOOGLE_GENERATIVE_AI_API_KEY = process.env.GEMINI_API_KEY;
    }

    const result = streamText({
      model: google(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"),
      system: buildGenieSystemPrompt(opts.user, currentState),
      messages: modelMessages,
      tools: instrumentedTools,
      stopWhen: stepCountIs(10),
    });

    for await (const delta of result.textStream) {
      assistantText += delta;
      opts.sendEvent({ type: "text_delta", text: delta });
    }

    try {
      const usage = await result.totalUsage;
      if (usage) {
        const inputTokens = Number(usage.inputTokens ?? 0);
        const outputTokens = Number(usage.outputTokens ?? 0);
        const totalTokens = Number(usage.totalTokens ?? inputTokens + outputTokens);
        opts.sendEvent({
          type: "usage",
          usage: { inputTokens, outputTokens, totalTokens },
        });
      }
    } catch {
      // Usage unavailable on aborted stream
    }
  } catch (err) {
    streamError = err instanceof Error ? err.message : "Genie AI encountered an error.";
    opts.sendEvent({ type: "error", message: streamError });
  } finally {
    await mcp.close().catch(() => {});
  }

  const finalState = deriveConversationState({
    user: opts.user,
    history: [
      ...opts.history,
      {
        id: "pending",
        role: "assistant",
        content: assistantText,
        timestamp: new Date().toISOString(),
        restaurants:
          restaurantsEmitted.length > 0 ? restaurantsEmitted : undefined,
        recommendations:
          recommendationsEmitted.length > 0 ? recommendationsEmitted : undefined,
        dishes: dishesEmitted.length > 0 ? dishesEmitted : undefined,
        preview: previewEmitted,
      },
    ],
    cart: latestCart,
    activePreview: orderPlacedThisTurn ? undefined : (previewEmitted ?? opts.activePreview),
    confirmationCount: previewEmitted ? 0 : opts.confirmationCount,
    orderPlacedThisTurn,
    selectedDishIds: opts.selectedDishIds,
  });
  opts.sendEvent({ type: "state", state: finalState });

  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content:
      assistantText ||
      (streamError ? "I could not complete that request." : "Done."),
    timestamp: new Date().toISOString(),
    toolTraces: traces.length > 0 ? traces : undefined,
    restaurants: restaurantsEmitted.length > 0 ? restaurantsEmitted : undefined,
    dishes: dishesEmitted.length > 0 ? dishesEmitted : undefined,
    recommendations:
      recommendationsEmitted.length > 0 ? recommendationsEmitted : undefined,
    preview: previewEmitted,
    order: orderEmitted,
    conversationState: finalState,
    error: streamError,
  };
}
