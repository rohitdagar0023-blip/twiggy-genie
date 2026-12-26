import {
  BACKEND_BASE_URL,
  clearServerSessionCookie,
  getServerSessionToken,
  setServerSessionCookie,
} from "@/lib/session";

export async function GET() {
  const token = await getServerSessionToken();
  if (!token) {
    return Response.json({ authenticated: false, user: null });
  }

  try {
    const resp = await fetch(`${BACKEND_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!resp.ok) {
      await clearServerSessionCookie();
      return Response.json({ authenticated: false, user: null });
    }
    const user = await resp.json();
    return Response.json({ authenticated: true, user });
  } catch {
    return Response.json(
      { authenticated: false, user: null, error: "Backend unavailable" },
      { status: 503 },
    );
  }
}

export async function POST(req: Request) {
  let body: { token?: string; expires_at?: string };
  try {
    body = (await req.json()) as { token?: string; expires_at?: string };
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = body.token?.trim();
  if (!token) {
    return Response.json({ error: "token is required." }, { status: 400 });
  }

  // Verify token against the real backend before setting the HttpOnly session cookie.
  let verify: Response;
  try {
    verify = await fetch(`${BACKEND_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    return Response.json(
      { error: "Twiggy backend is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
  if (!verify.ok) {
    return Response.json({ error: "Invalid bearer token." }, { status: 401 });
  }

  const user = await verify.json();
  await setServerSessionCookie(token, body.expires_at);
  return Response.json({ ok: true, user });
}

export async function DELETE() {
  const token = await getServerSessionToken();
  if (token) {
    try {
      await fetch(`${BACKEND_BASE_URL}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        cache: "no-store",
      });
    } catch {
      // Clear local session cookie even if backend is temporarily unreachable.
    }
  }
  await clearServerSessionCookie();
  return Response.json({ ok: true });
}
