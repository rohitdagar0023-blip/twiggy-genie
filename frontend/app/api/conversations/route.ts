import { createUserConversation, listUserConversations } from "@/lib/conversation-store";
import { getServerSessionToken } from "@/lib/session";

export async function GET() {
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const threads = await listUserConversations(token);
    return Response.json({ threads });
  } catch {
    return Response.json(
      { error: "Unable to load conversations from database." },
      { status: 503 },
    );
  }
}

export async function POST(req: Request) {
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  let title = "New conversation";
  try {
    const body = (await req.json()) as { title?: string };
    if (body.title) title = body.title;
  } catch {
    // allow empty body
  }
  try {
    const thread = await createUserConversation(token, title);
    return Response.json({ thread }, { status: 201 });
  } catch {
    return Response.json(
      { error: "Unable to create conversation in database." },
      { status: 503 },
    );
  }
}
