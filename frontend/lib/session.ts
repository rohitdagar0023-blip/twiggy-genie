import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "twiggy_session";
export const BACKEND_BASE_URL = (
  process.env.TWIGGY_BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export const TWIGGY_MCP_URL = (
  process.env.TWIGGY_MCP_URL || `${BACKEND_BASE_URL}/mcp`
).replace(/\/+$/, "");

export async function getServerSessionToken(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE_NAME)?.value?.trim();
  return value || null;
}

export async function setServerSessionCookie(token: string, expiresAtIso?: string): Promise<void> {
  const store = await cookies();
  const expires = expiresAtIso ? new Date(expiresAtIso) : undefined;
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(expires && !Number.isNaN(expires.getTime()) ? { expires } : {}),
  });
}

export async function clearServerSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
