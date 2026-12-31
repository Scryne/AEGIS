// Aynı-origin API proxy'si: /api/v1/* isteklerini backend'e iletir.
//
// Cookie'deki erişim token'ı Authorization'a çevrilir; tarayıcı token'ı hiç görmez.
// Erişim token'ı süresi dolmuşsa (401) ve yenileme cookie'si varsa bir kez /auth/refresh
// ile tazelenir, yeni erişim token'ı cookie'ye yazılır ve istek yeniden denenir.

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { apiTarget } from "@/lib/oturum";
import {
  API_URL,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  clearSessionCookies,
  refreshAccess,
  setAccessCookie,
} from "@/lib/server/session";

export const dynamic = "force-dynamic";

const FORWARDED_REQUEST_HEADERS = ["content-type", "accept"];

function buildHeaders(request: NextRequest, token: string | undefined): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor !== null) headers.set("x-forwarded-for", forwardedFor);
  if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
  return headers;
}

function unavailable(): NextResponse {
  return NextResponse.json(
    { error: { code: "service_unavailable", message: "Sunucuya ulaşılamadı; biraz sonra yeniden deneyin." } },
    { status: 503 },
  );
}

async function proxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await params;
  const target = apiTarget(API_URL, path, request.nextUrl.search);
  if (target === null) {
    return NextResponse.json({ error: { code: "not_found", message: "Kaynak bulunamadı." } }, { status: 404 });
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;
  const send = (token: string | undefined): Promise<Response> =>
    fetch(target, {
      method: request.method,
      headers: buildHeaders(request, token),
      body: bodyBuffer,
      cache: "no-store",
    });

  let backendResponse: Response;
  let refreshedAccess: string | null = null;
  let ended = false;
  try {
    backendResponse = await send(request.cookies.get(SESSION_COOKIE)?.value);
    // 401 → erişim token'ı tazelenmeyi dene (yenileme cookie'si varsa), bir kez yeniden dene.
    if (backendResponse.status === 401) {
      const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
      if (refreshToken === undefined) {
        ended = true;
      } else {
        const result = await refreshAccess(refreshToken, request.headers.get("x-forwarded-for"));
        if (result.kind === "unavailable") return unavailable();
        if (result.kind === "ok") {
          refreshedAccess = result.token;
          backendResponse = await send(refreshedAccess);
        }
        ended = backendResponse.status === 401;
      }
    }
  } catch {
    return unavailable();
  }

  const responseHeaders = new Headers(backendResponse.headers);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.delete("transfer-encoding");

  const out = new NextResponse(backendResponse.body, {
    status: backendResponse.status,
    headers: responseHeaders,
  });
  if (ended) clearSessionCookies(out);
  else if (refreshedAccess !== null) setAccessCookie(out, refreshedAccess);
  return out;
}

export { proxy as DELETE, proxy as GET, proxy as PATCH, proxy as POST, proxy as PUT };
