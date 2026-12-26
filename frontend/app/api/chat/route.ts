import crypto from "crypto";
import { runGenieAgent, type GenieStreamEvent } from "@/lib/agent";
import {
  getUserConversation,
  saveUserConversationMessages,
} from "@/lib/conversation-store";
import { hasExplicitConfirmation } from "@/lib/genie-prompt";
import { BACKEND_BASE_URL, getServerSessionToken } from "@/lib/session";
import type { CartResponse, ChatMessageItem, OrderPreviewResponse, UserMe } from "@/lib/types";

export const maxDuration = 120;

function countPriorConfirmationsAfterLastPreview(messages: ChatMessageItem[]): number {
  let lastPreviewIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].preview) {
      lastPreviewIdx = i;
      break;
    }
  }
  if (lastPreviewIdx === -1) return 0;
  let count = 0;
  for (let i = lastPreviewIdx + 1; i < messages.length; i++) {
    if (messages[i].role === "user" && hasExplicitConfirmation(messages[i].content)) {
      count++;
    }
  }
  return count;
}

function getLatestPreview(messages: ChatMessageItem[]): OrderPreviewResponse | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].preview) return messages[i].preview;
  }
  return undefined;
}

export async function POST(req: Request) {
  // 1. Read bearer token strictly from secure HttpOnly server-side session cookie.
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json(
      { error: "Authentication required. Please log in to chat with Genie." },
      { status: 401 },
    );
  }

  // 2. Verify Gemini API key (server-side only).
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      {
        error:
          "Genie AI is not configured yet. Set GEMINI_API_KEY (or GOOGLE_GENERATIVE_AI_API_KEY) in frontend/.env.local.",
      },
      { status: 503 },
    );
  }
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY && process.env.GEMINI_API_KEY) {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = process.env.GEMINI_API_KEY;
  }

  // 3. Parse user message.
  let body: { threadId?: string; message?: string; selectedDishIds?: string[] };
  try {
    body = (await req.json()) as {
      threadId?: string;
      message?: string;
      selectedDishIds?: string[];
    };
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const userText = body.message?.trim();
  if (!userText) {
    return Response.json({ error: "message is required." }, { status: 400 });
  }
  const selectedDishIds = Array.isArray(body.selectedDishIds)
    ? body.selectedDishIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).slice(0, 20)
    : undefined;

  // 4. Resolve authenticated user profile strictly from FastAPI (never trust client profile).
  let user: UserMe;
  try {
    const meResp = await fetch(`${BACKEND_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!meResp.ok) {
      return Response.json(
        { error: "Session expired or invalid. Please log in again." },
        { status: 401 },
      );
    }
    user = (await meResp.json()) as UserMe;
  } catch {
    return Response.json(
      { error: "Unable to reach Twiggy backend to verify your profile." },
      { status: 503 },
    );
  }

  // 5. Load user-isolated conversation history + authoritative backend cart in parallel.
  const threadId = body.threadId?.trim() || crypto.randomUUID();
  const [existingThread, activeCart] = await Promise.all([
    getUserConversation(token, threadId).catch(() => null),
    fetch(`${BACKEND_BASE_URL}/api/cart`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (r) => (r.ok ? ((await r.json()) as CartResponse) : null))
      .catch(() => null),
  ]);
  const priorMessages: ChatMessageItem[] = existingThread?.messages ?? [];

  const userMsg: ChatMessageItem = {
    id: crypto.randomUUID(),
    role: "user",
    content: userText,
    timestamp: new Date().toISOString(),
  };
  const updatedHistory = [...priorMessages, userMsg];

  const activePreview = getLatestPreview(priorMessages);
  const confirmationCount = countPriorConfirmationsAfterLastPreview(updatedHistory);

  // 6. Stream NDJSON events from runGenieAgent() (Gemini + dynamic remote MCP tools).
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: GenieStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        const assistantMsg = await runGenieAgent({
          bearerToken: token,
          user,
          threadId,
          history: updatedHistory,
          latestUserText: userText,
          activePreview,
          activeCart,
          confirmationCount,
          selectedDishIds,
          sendEvent,
        });

        await saveUserConversationMessages(token, threadId, [
          ...updatedHistory,
          assistantMsg,
        ]).catch(() => {});

        sendEvent({ type: "done", message: assistantMsg });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not connect to remote MCP server.";
        sendEvent({ type: "error", message: msg });
        sendEvent({
          type: "done",
          message: {
            id: crypto.randomUUID(),
            role: "assistant",
            content: "I couldn't connect to Twiggy's MCP tools right now.",
            timestamp: new Date().toISOString(),
            error: msg,
          },
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
}
