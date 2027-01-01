// ŞİB taslakları (E2.2): uyum görevlisinin MASAK Online'a girmeden önce hazırladığı bildirimler.
//
// Yalnız sahip ve uyum görevlisi görür; diğer rollere sayfa yerine bir açıklama gösterilir
// (backend zaten 403 döner). Taslak burada açılmaz: varlık sayfasından, dosyanın bağlamında açılır.

import { Baslik } from "@/components/baslik";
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
      <div className="page">
        <Baslik baslik="ŞİB taslakları" aciklama="Bu sayfa yalnız sahip ve uyum görevlisi rolüne açıktır." />
      </div>
    );
  }
  const offset = parseOffset((await searchParams).offset);
  const res = await serverFetch(`/sib-drafts?limit=${PAGE_SIZE}&offset=${offset}`);
  const data = res.ok ? ((await res.json()) as { items: SibOzet[]; total: number }) : null;

  return (
    <div className="page">
      <Baslik baslik="Şüpheli işlem bildirimi taslakları" aciklama={SORUMLULUK_NOTU} />

      <div role="note" className="panel bg-danger-soft px-5 py-4 text-sm text-danger md:px-6">
        <strong className="font-semibold">Gizli.</strong> {GIZLILIK_NOTU}
      </div>

      {data === null ? (
        <p role="alert" className="panel bg-danger-soft p-5 text-sm text-danger">
          Taslaklar yüklenemedi. Sayfayı yenileyin; sorun sürerse sistem yöneticinize haber verin.
        </p>
      ) : data.items.length === 0 ? (
        <div className="panel p-5 md:p-6">
          <p className="font-semibold">Henüz taslak yok.</p>
          <p className="mt-1 text-sm text-muted">
            Taslak, varlık sayfasındaki &quot;ŞİB taslağı hazırla&quot; düğmesiyle dosyadan ön
            doldurularak açılır.
          </p>
        </div>
      ) : (
        <ul className="rows panel p-2 md:p-3">
          {data.items.map((t) => (
            <li key={t.id}>
              <Link href={`/sib/${t.id}`} className="row-link flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{t.reference_no}</p>
                <p className="truncate text-sm text-fg">{t.entity_name}</p>
                <p className="text-sm text-muted">
                  Son değişiklik {formatDateTime(t.updated_at)}
                  {t.export_count > 0 && ` · ${t.export_count} kez dışa aktarıldı`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {t.unreadable && <span className="text-sm text-danger">Bu anahtarla okunamıyor</span>}
                {t.status !== "iptal" && t.errors > 0 && (
                  <span className="text-sm text-danger">{t.errors} eksik</span>
                )}
                <span
                  className={`chip ${SIB_STATUS_TONE[t.status]}`}
                >
                  {SIB_STATUS_LABELS[t.status]}
                </span>
              </div>
              </Link>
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
