// Oturum cookie'leri: adlar, ayarlar ve erişim jetonunun tazelenmesi. `proxy.ts` ve route
// handler'lar aynı kuralı kullanır.

import type { NextResponse } from "next/server";

import { accessMaxAge } from "@/lib/oturum";

/** Backend API taban URL'i (yalnızca sunucuda okunur). */
export const API_URL =
  process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Oturum (erişim) token'ının saklandığı httpOnly cookie adı. */
export const SESSION_COOKIE = "aegis_token";

/** Yenileme token'ının saklandığı httpOnly cookie adı. */
export const REFRESH_COOKIE = "aegis_refresh";

/** Yenileme cookie ömrü — backend yenileme token'ı ömrüyle hizalı (30 gün). */
const REFRESH_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const COOKIE = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

export function setAccessCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, { ...COOKIE, maxAge: accessMaxAge(token) });
}

export function setRefreshCookie(response: NextResponse, token: string): void {
  response.cookies.set(REFRESH_COOKIE, token, { ...COOKIE, maxAge: REFRESH_MAX_AGE_SECONDS });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
}

export type RefreshResult =
  | { kind: "ok"; token: string }
  /** Sunucu yenilemeyi reddetti: oturum bitti. */
  | { kind: "rejected" }
  /** Sunucuya ulaşılamadı ya da geçici hata: oturum hakkında bir şey söylenemez, cookie silinmez. */
  | { kind: "unavailable" };

export async function refreshAccess(refreshToken: string, forwardedFor: string | null): Promise<RefreshResult> {
  const headers = new Headers({ "content-type": "application/json" });
  if (forwardedFor !== null) headers.set("x-forwarded-for", forwardedFor);
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers,
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401 || res.status === 422) return { kind: "rejected" };
    if (!res.ok) return { kind: "unavailable" };
    const body = (await res.json().catch(() => null)) as { access_token?: string } | null;
    return body?.access_token ? { kind: "ok", token: body.access_token } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Oturumu sunucuda kapatır. `false`: sunucu onaylamadı, jeton süresi dolana kadar geçerli kalabilir. */
export async function revokeSession(refreshToken: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/logout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
