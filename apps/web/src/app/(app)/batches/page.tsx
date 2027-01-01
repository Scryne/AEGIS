// Toplu tarama (E3.3): CSV yükle, sütunları eşle, önizlemeyi doğrula, başlat.
// Satırlar kütükle çözümlenir (aynı müşteri iki kez açılmaz), her biri kendi taramasını alır.

import { Baslik } from "@/components/baslik";
import Link from "next/link";

import { BatchUpload } from "@/components/batch-upload";
import { Pager, parseOffset } from "@/components/notices";
import { BATCH_STATUS_LABELS, type Batch } from "@/lib/batches";
import { serverFetch } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDateTime } from "@/lib/tarih";

const PAGE_SIZE = 50;

export const metadata = { title: "Toplu Tarama" };

export const dynamic = "force-dynamic";

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const offset = parseOffset((await searchParams).offset);
  const user = await getCurrentUser();
  const res = await serverFetch(`/batches?limit=${PAGE_SIZE}&offset=${offset}`);
  const data = res.ok ? ((await res.json()) as { items: Batch[]; total: number }) : null;
  const canWrite = user.role !== "auditor";

  return (
    <div className="page">
      <Baslik
        baslik="Toplu tarama"
        aciklama="Müşteri listenizi CSV olarak yükleyin. Her satır kütükteki kayıtla eşleştirilir (vergi no ya da ad), yoksa yeni varlık açılır, sonra yaptırım ve PEP listelerinde taranır. Kütükte birden çok benzer kayıt varsa satır taranmadan size sorulur. Her satır aylık sorgu hakkınızdan düşer."
      />

      {canWrite && (
        <section aria-labelledby="yeni-baslik" className="panel p-5 md:p-6">
          <h2 id="yeni-baslik" className="mb-3 section-title">
            Yeni toplu iş
          </h2>
          <BatchUpload />
        </section>
      )}

      <section aria-labelledby="gecmis-baslik" className="panel p-5 md:p-6">
        <h2 id="gecmis-baslik" className="section-title mb-2">
          Toplu işler
        </h2>
        {data === null ? (
          <p role="alert" className="text-sm text-danger">
            Toplu işler yüklenemedi; bu, iş olmadığı anlamına gelmez. Sayfayı yenileyin.
          </p>
        ) : data.items.length === 0 ? (
          <p className="text-sm text-muted">
            Henüz toplu iş yok.
          </p>
        ) : (
          <ul className="rows">
            {data.items.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/batches/${b.id}`}
                  className="row-link -mx-3 grid gap-2 px-3 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{b.file_name}</p>
                    <p className="text-sm text-muted">
                      {formatDateTime(b.created_at)} · {b.total_rows} satır ·{" "}
                      {b.counts.done} tarandı
                      {b.counts.failed > 0 && <span className="text-danger"> · {b.counts.failed} başarısız</span>}
                      {b.counts.needs_review > 0 && (
                        <span className="text-warning"> · {b.counts.needs_review} karar bekliyor</span>
                      )}
                      {b.risk.sanction_rows > 0 && (
                        <span className="text-danger"> · {b.risk.sanction_rows} yaptırım adayı</span>
                      )}
                    </p>
                  </div>
                  <span className="chip w-fit">{BATCH_STATUS_LABELS[b.status]}</span>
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
            hrefFor={(next) => (next > 0 ? `/batches?offset=${next}` : "/batches")}
          />
        )}
      </section>
    </div>
  );
}
