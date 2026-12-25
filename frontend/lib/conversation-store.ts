import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { ChatMessageItem, ChatThread } from "./types";

const STORE_ROOT = path.join(process.cwd(), ".data", "conversations");

function userFilePath(userId: string): string {
  const digest = crypto.createHash("sha256").update(userId).digest("hex");
  return path.join(STORE_ROOT, `${digest}.json`);
}

async function ensureStoreDir(): Promise<void> {
  await fs.mkdir(STORE_ROOT, { recursive: true, mode: 0o700 });
}

async function readUserThreads(userId: string): Promise<ChatThread[]> {
  try {
    const raw = await fs.readFile(userFilePath(userId), "utf8");
    const parsed = JSON.parse(raw) as ChatThread[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeUserThreads(userId: string, threads: ChatThread[]): Promise<void> {
  await ensureStoreDir();
  const target = userFilePath(userId);
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(threads, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  await fs.rename(tmp, target);
}

/**
 * Multi-user isolated conversation store keyed strictly by SHA-256(authenticated userId).
 * A user can never read, list, append to, or delete another user's conversations.
 */
export async function listUserConversations(userId: string): Promise<ChatThread[]> {
  return readUserThreads(userId);
}

export async function getUserConversation(
  userId: string,
  threadId: string,
): Promise<ChatThread | null> {
  const threads = await readUserThreads(userId);
  return threads.find((t) => t.id === threadId) ?? null;
}

export async function createUserConversation(
  userId: string,
  title = "New conversation",
): Promise<ChatThread> {
  const threads = await readUserThreads(userId);
  const thread: ChatThread = {
    id: crypto.randomUUID(),
    title: title.slice(0, 60) || "New conversation",
    createdAt: new Date().toISOString(),
    messages: [],
  };
  await writeUserThreads(userId, [thread, ...threads]);
  return thread;
}

export async function saveUserConversationMessages(
  userId: string,
  threadId: string,
  messages: ChatMessageItem[],
  title?: string,
): Promise<ChatThread> {
  const threads = await readUserThreads(userId);
  const idx = threads.findIndex((t) => t.id === threadId);
  const derivedTitle =
    title?.trim().slice(0, 60) ||
    messages.find((m) => m.role === "user")?.content.slice(0, 42) ||
    "New conversation";

  if (idx === -1) {
    const created: ChatThread = {
      id: threadId,
      title: derivedTitle,
      createdAt: new Date().toISOString(),
      messages,
    };
    await writeUserThreads(userId, [created, ...threads]);
    return created;
  }

  const updated: ChatThread = {
    ...threads[idx],
    title: threads[idx].title === "New conversation" ? derivedTitle : threads[idx].title,
    messages,
  };
  const next = [...threads];
  next[idx] = updated;
  await writeUserThreads(userId, next);
  return updated;
}

export async function deleteUserConversation(
  userId: string,
  threadId: string,
): Promise<boolean> {
  const threads = await readUserThreads(userId);
  const filtered = threads.filter((t) => t.id !== threadId);
  if (filtered.length === threads.length) return false;
  await writeUserThreads(userId, filtered);
  return true;
}
