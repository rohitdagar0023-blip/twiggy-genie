import { deleteUserConversation, getUserConversation } from "@/lib/conversation-store";
import { getServerSessionToken } from "@/lib/session";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const thread = await getUserConversation(token, id);
    if (!thread) {
      return Response.json({ error: "Conversation not found." }, { status: 404 });
    }
    return Response.json({ thread });
  } catch {
    return Response.json(
      { error: "Unable to load conversation from database." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const deleted = await deleteUserConversation(token, id);
    if (!deleted) {
      return Response.json({ error: "Conversation not found." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      { error: "Unable to delete conversation from database." },
      { status: 503 },
    );
  }
}
