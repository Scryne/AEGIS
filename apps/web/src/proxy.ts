// Next.js 16: `middleware.ts` → `proxy.ts` (Node runtime). Bu dosya yalnız oturumun
// SÜRMESİNİ sağlar: erişim jetonu bitmişse yenileme cookie'siyle tazeler, oturum yoksa
// /login'e gönderir. GERÇEK yetkilendirme her API çağrısında backend JWT doğrulamasıyla
// yapılır (bkz. CLAUDE.md).
//
// Sunucu bileşenleri cookie YAZAMAZ; tazeleme bu yüzden sayfa çizilmeden önce, burada olur.

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { needsRefresh, safeNext } from "@/lib/oturum";
import {
  API_URL,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  clearSessionCookies,
  refreshAccess,
  setAccessCookie,
} from "@/lib/server/session";
import { PATH_HEADER } from "@/lib/server/user-path";

async function sessionRejected(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.status === 401;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const isLogin = pathname === "/login";

  let token = request.cookies.get(SESSION_COOKIE)?.value;
  let refreshed: string | null = null;
  let ended = false;

  // Sayfa "oturum bitti" diye buraya yolladıysa jeton süresi dolmadan geçersizleşmiştir
  // (iptal, pasif kullanıcı). Bağlantıya güvenilmez, sunucuya sorulur: yoksa dışarıdan bir
  // bağlantı oturum kapattırabilir, sorulmazsa /login ile /dashboard arasında döngü olur.
  if (isLogin && token !== undefined && request.nextUrl.searchParams.has("oturum")) {
    if (await sessionRejected(token)) token = undefined;
  }

  if (needsRefresh(token)) {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    token = undefined;
    if (refreshToken !== undefined) {
      const result = await refreshAccess(refreshToken, forwardedFor);
      if (result.kind === "ok") token = refreshed = result.token;
      else if (result.kind === "rejected") ended = true;
      else {
        // Sunucu yanıt vermiyor: oturum bitmiş sayılmaz, sayfa kendi hata hâlini gösterir.
        return NextResponse.next({ request: { headers: withPath(request, pathname + search) } });
      }
    }
  }

  let response: NextResponse;
  if (isLogin && token !== undefined) {
    response = NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url));
  } else if (!isLogin && token === undefined) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    if (ended) url.searchParams.set("oturum", "bitti");
    response = NextResponse.redirect(url);
  } else {
    if (refreshed !== null) request.cookies.set(SESSION_COOKIE, refreshed);
    response = NextResponse.next({ request: { headers: withPath(request, pathname + search) } });
  }

  if (refreshed !== null) setAccessCookie(response, refreshed);
  else if (token === undefined && (ended || request.cookies.has(SESSION_COOKIE))) clearSessionCookies(response);
  return response;
}

function withPath(request: NextRequest, path: string): Headers {
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);
  return headers;
}

// Giriş isteyen her bölüm; yeni bölüm eklenince buraya da yazılır (tests/oturum.test.ts denetler).
export const config = {
  matcher: [
    "/login",
    "/audit/:path*",
    "/batches/:path*",
    "/cases/:path*",
    "/dashboard/:path*",
    "/entities/:path*",
    "/integrations/:path*",
    "/monitoring/:path*",
    "/plan/:path*",
    "/quality/:path*",
    "/screenings/:path*",
    "/settings/:path*",
    "/sib/:path*",
  ],
};
