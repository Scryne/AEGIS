/** Sunucunun Türkçe hata iletisi (`error.message`); gövde okunamazsa verilen metin. */
export async function apiError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: unknown } } | null;
  const message = body?.error?.message;
  return typeof message === "string" && message !== "" ? message : fallback;
}
