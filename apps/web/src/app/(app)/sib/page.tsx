// ŞİB taslakları (E2.2): uyum görevlisinin MASAK Online'a girmeden önce hazırladığı bildirimler.
//
// Yalnız sahip ve uyum görevlisi görür; diğer rollere sayfa yerine bir açıklama gösterilir
// (backend zaten 403 döner). Taslak burada açılmaz: varlık sayfasından, dosyanın bağlamında açılır.

import Link from "next/link";

import { Pager, parseOffset } from "@/components/notices";
import { serverFetch } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import {
  GIZLILIK_NOTU,
  SIB_ROLES,
  SIB_STATUS_LABELS,
  SIB_STATUS_TONE,
  SORUMLULUK_NOTU,
  type SibOzet,
} from "@/lib/sib";
import { formatDateTime } from "@/lib/tarih";

const PAGE_SIZE = 50;

export const metadata = { title: "ŞİB Taslakları" };

export const dynamic = "force-dynamic";

export default async function SibListPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const user = await getCurrentUser();
  if (!(SIB_ROLES as readonly string[]).includes(user.role)) {
    return (
      <div className="page panel p-6 text-sm text-muted">
        Bu sayfa yalnız sahip ve uyum görevlisi rolüne açıktır.
      </div>
    );
  }
  const offset = parseOffset((await searchParams).offset);
  const res = await serverFetch(`/sib-drafts?limit=${PAGE_SIZE}&offset=${offset}`);
  const data = res.ok ? ((await res.json()) as { items: SibOzet[]; total: number }) : null;

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="page-title">Şüpheli işlem bildirimi taslakları</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">{SORUMLULUK_NOTU}</p>
      </div>

      <div role="note" className="rounded-card border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
        <strong className="font-semibold">Gizli.</strong> {GIZLILIK_NOTU}
      </div>

      {data === null ? (
        <p role="alert" className="rounded-card border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
          Taslaklar yüklenemedi. Sayfayı yenileyin; sorun sürerse sistem yöneticinize haber verin.
        </p>
      ) : data.items.length === 0 ? (
        <div className="panel p-8 text-center">
          <p className="text-sm font-medium text-fg">Henüz taslak yok.</p>
          <p className="mt-1 text-xs text-muted">
            Taslak, varlık sayfasındaki &quot;ŞİB taslağı hazırla&quot; düğmesiyle dosyadan ön
            doldurularak açılır.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border panel">
          {data.items.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <Link href={`/sib/${t.id}`} className="font-mono text-sm font-medium text-fg underline">
                  {t.reference_no}
                </Link>
                <p className="truncate text-sm text-fg">{t.entity_name}</p>
                <p className="text-xs text-muted">
                  Son değişiklik {formatDateTime(t.updated_at)}
                  {t.export_count > 0 && ` · ${t.export_count} kez dışa aktarıldı`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {t.unreadable && <span className="text-xs text-danger">Bu anahtarla okunamıyor</span>}
                {t.status !== "iptal" && t.errors > 0 && (
                  <span className="text-xs text-danger">{t.errors} eksik</span>
                )}
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-medium ${SIB_STATUS_TONE[t.status]}`}
                >
                  {SIB_STATUS_LABELS[t.status]}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data !== null && (
        <Pager
          offset={offset}
          shown={data.items.length}
          total={data.total}
          pageSize={PAGE_SIZE}
          hrefFor={(next) => (next > 0 ? `/sib?offset=${next}` : "/sib")}
        />
      )}
    </div>
  );
}
