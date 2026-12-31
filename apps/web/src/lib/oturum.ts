// Oturum ve proxy'nin saf yardımcıları (Next'e bağımlı değil; tests/ altında doğrudan sınanır).

/** Erişim cookie'sinin, jetonun kendi süresi okunamazsa kullanılan ömrü (60 dk). */
export const ACCESS_FALLBACK_SECONDS = 60 * 60;

/** Jeton bitmeden bu kadar önce süresi dolmuş sayılır; istek yoldayken düşmesin. */
const LEEWAY_SECONDS = 30;

/** JWT'nin `exp` alanı (saniye). İmza burada DOĞRULANMAZ; yalnız ne zaman tazeleneceğine bakılır. */
export function tokenExpiry(token: string): number | null {
  const part = token.split(".")[1];
  if (part === undefined) return null;
  try {
    const payload = JSON.parse(atob(part.replaceAll("-", "+").replaceAll("_", "/"))) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

/** Cookie ömrü jetonun gerçek süresinden gelir: sunucudaki süre ayarı değişse de ikisi ayrışmaz. */
export function accessMaxAge(token: string, nowMs: number = Date.now()): number {
  const exp = tokenExpiry(token);
  if (exp === null) return ACCESS_FALLBACK_SECONDS;
  return Math.max(0, Math.floor(exp - nowMs / 1000));
}

export function needsRefresh(token: string | undefined, nowMs: number = Date.now()): boolean {
  if (token === undefined || token === "") return true;
  const exp = tokenExpiry(token);
  return exp !== null && exp - LEEWAY_SECONDS <= nowMs / 1000;
}

/** Girişten sonra dönülecek adres: yalnız bu sitenin içindeki bir yol, aksi hâlde panel. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/dashboard";
  // Tarayıcı "\" karakterini "/" sayar, sekme ve satır sonunu atar: hepsi URL ile çözülüp karşılaştırılır.
  try {
    const url = new URL(next, "http://aegis.invalid");
    if (url.origin !== "http://aegis.invalid") return "/dashboard";
    if (url.pathname === "/" || url.pathname === "/login" || url.pathname.startsWith("/api/")) return "/dashboard";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/dashboard";
  }
}

/**
 * Proxy hedefi. Parçalar yeniden kodlanır; `.` ve `..` kabul edilmez, yoksa istek
 * `/api/v1` ön ekinin dışına çıkabilirdi.
 */
export function apiTarget(base: string, segments: string[], search: string): URL | null {
  if (segments.length === 0 || segments.some((s) => s === "" || s === "." || s === "..")) return null;
  const url = new URL(`${base}/api/v1/${segments.map(encodeURIComponent).join("/")}`);
  url.search = search;
  return url;
}
