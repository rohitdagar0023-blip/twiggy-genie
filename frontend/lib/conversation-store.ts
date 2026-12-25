import type { ChatMessageItem, ChatThread } from "./types";

function getBackendBaseUrl(): string {
  return (
    process.env.TWIGGY_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

/**
 * Durable multi-user conversation store backed by FastAPI + Supabase PostgreSQL.
 *
 * Replaces ephemeral local-disk JSON storage so conversations survive Vercel
 * serverless cold starts and stay strictly isolated per authenticated bearer token.
 */
async function backendFetch(
  path: string,
  bearerToken: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(`${getBackendBaseUrl()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
}

export async function listUserConversations(bearerToken: string): Promise<ChatThread[]> {
  const resp = await backendFetch("/api/conversations", bearerToken);
  if (!resp.ok) {
    throw new Error(`Failed to list conversations (${resp.status})`);
  }
  const data = (await resp.json()) as { threads: ChatThread[] };
  return Array.isArray(data.threads) ? data.threads : [];
}

export async function getUserConversation(
  bearerToken: string,
  threadId: string,
): Promise<ChatThread | null> {
  const resp = await backendFetch(
    `/api/conversations/${encodeURIComponent(threadId)}`,
    bearerToken,
  );
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`Failed to load conversation (${resp.status})`);
  }
  return (await resp.json()) as ChatThread;
}

export async function createUserConversation(
  bearerToken: string,
  title = "New conversation",
): Promise<ChatThread> {
  const resp = await backendFetch("/api/conversations", bearerToken, {
    method: "POST",
    body: JSON.stringify({ title: title.slice(0, 60) || "New conversation" }),
  });
  if (!resp.ok) {
    throw new Error(`Failed to create conversation (${resp.status})`);
  }
  return (await resp.json()) as ChatThread;
}

export async function saveUserConversationMessages(
  bearerToken: string,
  threadId: string,
  messages: ChatMessageItem[],
  title?: string,
): Promise<ChatThread> {
  const resp = await backendFetch(
    `/api/conversations/${encodeURIComponent(threadId)}/messages`,
    bearerToken,
    {
      method: "PUT",
      body: JSON.stringify({
        title: title?.trim().slice(0, 60) || undefined,
        messages,
      }),
    },
  );
  if (!resp.ok) {
    throw new Error(`Failed to save conversation messages (${resp.status})`);
  }
  return (await resp.json()) as ChatThread;
}

export async function deleteUserConversation(
  bearerToken: string,
  threadId: string,
): Promise<boolean> {
  const resp = await backendFetch(
    `/api/conversations/${encodeURIComponent(threadId)}`,
    bearerToken,
    { method: "DELETE" },
  );
  if (resp.status === 404) return false;
  if (!resp.ok) {
    throw new Error(`Failed to delete conversation (${resp.status})`);
  }
  return true;
}
