// Sayfaların ortak hâlleri: "yüklenemedi" (boş listeden ayrı), liste tazeliği, sayfalama.

import Link from "next/link";

import type { DatasetFreshness } from "@/lib/screening";
import { freshnessIssues } from "@/lib/screening";

/** Bir bölümün verisi gelmediğinde: "kayıt yok" ile karıştırılmasın diye her zaman ayrı yazılır. */
export function LoadFailed({ what }: { what: string }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {what} yüklenemedi; bu, kayıt olmadığı anlamına gelmez. Sayfayı yenileyin.
    </p>
  );
}

/** Şifreli alanı bu anahtarla çözülemeyen kayıt: sunucunun açıklamasıyla, sayfa yerine. */
export function UnreadableRecord({ message, backHref, backLabel }: { message: string; backHref: string; backLabel: string }) {
  return (
    <div className="page space-y-4">
      <Link href={backHref} className="back-link">
        ← {backLabel}
      </Link>
      <div role="alert" className="rounded-card border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
        <h1 className="font-semibold">Kayıt açılamadı</h1>
        <p className="mt-1">{message}</p>
      </div>
    </div>
  );
}

/** Yanıt "şifreli alan okunamıyor" hatasıysa iletisi, değilse `null`. */
export async function unreadableMessage(res: Response): Promise<string | null> {
  const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  return body?.error?.code === "data_unreadable" ? (body.error.message ?? "Şifreli alan okunamıyor.") : null;
}

/** Yaptırım listelerinin durumu. Eski, eksik ya da okunamayan liste sonuçlardan ÖNCE söylenir. */
export function FreshnessNotice({ freshness }: { freshness: DatasetFreshness | null }) {
  const issues = freshnessIssues(freshness);
  if (issues.length === 0) return null;
  return (
    <div role="status" className="rounded-card border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
      <strong className="font-semibold">Yaptırım verisi eksik ya da güncel değil.</strong> {issues.join(" ")} Bu
      durumda alınan &ldquo;eşleşme yok&rdquo; sonucu kesin kabul edilmemelidir.
    </div>
  );
}

/** Önceki/sonraki bağlantıları; tek sayfaya sığan listede görünmez. */
export function Pager({
  offset,
  shown,
  total,
  pageSize,
  hrefFor,
}: {
  offset: number;
  shown: number;
  total: number;
  pageSize: number;
  hrefFor: (offset: number) => string;
}) {
  const hasPrev = offset > 0;
  const hasNext = offset + shown < total;
  if (!hasPrev && !hasNext) return null;
  return (
    <nav aria-label="Sayfalar" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      {hasPrev && (
        <Link href={hrefFor(Math.max(0, offset - pageSize))} className="btn-quiet">
          ← Önceki
        </Link>
      )}
      {hasNext && (
        <Link href={hrefFor(offset + pageSize)} className="btn-quiet">
          Sonraki →
        </Link>
      )}
      {shown > 0 && (
        <span className="text-xs text-muted">
          {total} kaydın {offset + 1}–{offset + shown} arası
        </span>
      )}
    </nav>
  );
}

/** `?offset=` değerini güvenli tam sayıya çevirir. */
export function parseOffset(value: string | undefined): number {
  const n = Number.parseInt(value ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
