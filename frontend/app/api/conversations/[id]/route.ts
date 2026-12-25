import { deleteUserConversation, getUserConversation } from "@/lib/conversation-store";
import { BACKEND_BASE_URL, getServerSessionToken } from "@/lib/session";

async function resolveUserId(): Promise<string | null> {
  const token = await getServerSessionToken();
  if (!token) return null;
  const resp = await fetch(`${BACKEND_BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!resp.ok) return null;
  const user = (await resp.json()) as { id: string };
  return user.id;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await resolveUserId();
  if (!userId) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  const thread = await getUserConversation(userId, id);
  if (!thread) {
    return Response.json({ error: "Conversation not found." }, { status: 404 });
  }
  return Response.json({ thread });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await resolveUserId();
  if (!userId) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  const deleted = await deleteUserConversation(userId, id);
  if (!deleted) {
    return Response.json({ error: "Conversation not found." }, { status: 404 });
  }
  return Response.json({ ok: true });
}
