// Taramalar — liste + yeni tarama formu + veri tazeliği uyarısı.

import Link from "next/link";

import { FreshnessNotice, LoadFailed, Pager, parseOffset } from "@/components/notices";
import { ScreeningForm } from "@/components/screening-form";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDateTime } from "@/lib/tarih";
import type { DatasetFreshness, ScreeningList } from "@/lib/screening";
import { STATUS_LABELS, TONE_CLASSES, isPartial, riskHeadline } from "@/lib/screening";

export const metadata = { title: "Taramalar" };

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function ScreeningsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; offset?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const onlyQueue = params.view === "bekleyen";
  const offset = parseOffset(params.offset);
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (onlyQueue) query.set("needs_action", "true");
  const [list, freshness] = await Promise.all([
    serverJson<ScreeningList>(`/screenings?${query}`),
    serverJson<DatasetFreshness>("/screenings/datasets"),
  ]);
  const hrefFor = (next: number) => {
    const target = new URLSearchParams();
    if (onlyQueue) target.set("view", "bekleyen");
    if (next > 0) target.set("offset", String(next));
    return target.size > 0 ? `/screenings?${target}` : "/screenings";
  };
  const canRun = user.role !== "auditor";

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="page-title">Taramalar</h1>
        <p className="text-sm text-muted">
          Yaptırım, PEP ve MASAK dondurma listelerine karşı tarama.
        </p>
      </div>

      {/* Bayat veriyle yapılan tarama "temiz" görünür ama güvenilmezdir — uyarı
          sonuçlardan ÖNCE gösterilir. */}
      <FreshnessNotice freshness={freshness} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {canRun && (
        <section className="panel p-5">
          <h2 className="mb-4 eyebrow">
            Yeni tarama
          </h2>
          <ScreeningForm />
        </section>
      )}

      <section className="panel p-5">
        <h2 className="mb-3 eyebrow">
          {onlyQueue ? "İş bekleyen taramalar" : "Geçmiş taramalar"} {list !== null && `(${list.total})`}
        </h2>
        {onlyQueue && (
          <p className="mb-3 text-xs text-muted">
            Sonuç vermeyen ya da kararı bekleyen taramalar, en acil üstte.{" "}
            <Link href="/screenings" className="text-primary underline underline-offset-2">
              Tüm taramaları göster
            </Link>
          </p>
        )}
        {list === null ? (
          <LoadFailed what="Taramalar" />
        ) : list.items.length === 0 ? (
          <p className="text-sm text-muted">
            {onlyQueue ? "Karar bekleyen tarama yok." : offset > 0 ? "Bu sayfada tarama yok." : "Henüz tarama yapılmadı."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {list.items.map((screening) => {
              const headline = riskHeadline(screening);
              return (
                <li key={screening.id} className="py-3">
                  <Link href={`/screenings/${screening.id}`} className="block hover:opacity-80">
                    <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-fg">{screening.subject_name}</div>
                        <div className="mt-0.5 text-xs text-muted">
                          {formatDateTime(screening.created_at)} · {screening.subjects.length} özne ·{" "}
                          {isPartial(screening) ? "Yarım kaldı" : STATUS_LABELS[screening.status]}
                        </div>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-1 text-xs sm:shrink-0 ${TONE_CLASSES[headline.tone]}`}
                      >
                        {headline.text}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {list !== null && (
          <Pager offset={offset} shown={list.items.length} total={list.total} pageSize={PAGE_SIZE} hrefFor={hrefFor} />
        )}
      </section>
      </div>
    </div>
  );
}
