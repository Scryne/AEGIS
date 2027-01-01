// Oturum uçları: backend'e giriş yapar, JWT'leri httpOnly cookie'lere yazar.
//
// Token'lar tarayıcı JS'ine hiç verilmez (XSS'e karşı); API çağrıları aynı-origin
// /api/v1 proxy'si üzerinden, cookie'deki erişim token'ı Authorization'a çevrilerek gider.

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  API_URL,
  REFRESH_COOKIE,
  clearSessionCookies,
  revokeSession,
  setAccessCookie,
  setRefreshCookie,
} from "@/lib/server/session";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const credentials: unknown = await request.json().catch(() => null);
  if (credentials === null || typeof credentials !== "object") {
    return NextResponse.json(
      { error: { code: "validation_error", message: "Geçersiz istek gövdesi." } },
      { status: 422 },
    );
  }

  const headers = new Headers({ "content-type": "application/json" });
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor !== null) headers.set("x-forwarded-for", forwardedFor);

  let backendResponse: Response;
  try {
    backendResponse = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify(credentials),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return NextResponse.json(
      { error: { code: "service_unavailable", message: "Kimlik servisine ulaşılamadı." } },
      { status: 503 },
    );
  }
  const payload: unknown = await backendResponse.json().catch(() => null);

  if (!backendResponse.ok) {
    return NextResponse.json(
      payload ?? { error: { code: "internal_error", message: "Giriş başarısız." } },
      { status: backendResponse.status },
    );
  }

  const tokens = payload as { access_token?: string; refresh_token?: string };
  if (tokens.access_token === undefined || tokens.refresh_token === undefined) {
    return NextResponse.json(
      { error: { code: "internal_error", message: "Beklenmeyen giriş yanıtı." } },
      { status: 502 },
    );
  }

  const response = NextResponse.json({ ok: true });
  setAccessCookie(response, tokens.access_token);
  setRefreshCookie(response, tokens.refresh_token);
  return response;
}

/**
 * Çıkış: oturum sunucuda da kapatılır, yani kopyalanmış bir jeton da artık çalışmaz. Cookie'ler her
 * durumda silinir; sunucuya ulaşılamadıysa `revoked: false` döner ve giriş sayfası bunu söyler.
 */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const revoked = refreshToken === undefined || (await revokeSession(refreshToken));
  const response = NextResponse.json({ ok: true, revoked });
  clearSessionCookies(response);
  return response;
}
