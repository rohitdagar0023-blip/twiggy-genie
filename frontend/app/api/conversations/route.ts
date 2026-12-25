import { createUserConversation, listUserConversations } from "@/lib/conversation-store";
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

export async function GET() {
  const userId = await resolveUserId();
  if (!userId) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  const threads = await listUserConversations(userId);
  return Response.json({ threads });
}

export async function POST(req: Request) {
  const userId = await resolveUserId();
  if (!userId) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  let title = "New conversation";
  try {
    const body = (await req.json()) as { title?: string };
    if (body.title) title = body.title;
  } catch {
    // allow empty body
  }
  const thread = await createUserConversation(userId, title);
  return Response.json({ thread }, { status: 201 });
}
