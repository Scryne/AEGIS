// Sunucu tarafı (route handler / server component) yardımcıları — tarayıcıya sızmaz.

import { cookies } from "next/headers";

import { API_URL, SESSION_COOKIE } from "@/lib/server/session";

export { API_URL, SESSION_COOKIE };

/** Sunucu bileşeninin bir uç için bekleyeceği azami süre. */
const TIMEOUT_MS = 30_000;

/**
 * Sunucu bileşeninden backend'e kimlikli istek (cookie'deki erişim token'ı ile).
 * Token tarayıcıya hiç açılmaz. Backend'e ulaşılamazsa istisna yerine 503 döner: her sayfa
 * "yüklenemedi" hâlini tek yoldan (`!res.ok`) gösterir.
 */
export async function serverFetch(path: string): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    return await fetch(`${API_URL}/api/v1${path}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return Response.json(
      { error: { code: "service_unavailable", message: "Sunucuya ulaşılamadı." } },
      { status: 503 },
    );
  }
}

/** Yanıt başarılıysa gövdesi, değilse `null` ("yüklenemedi"; boş listeyle karıştırılmaz). */
export async function serverJson<T>(path: string): Promise<T | null> {
  const res = await serverFetch(path);
  return res.ok ? ((await res.json()) as T) : null;
}
