// Taramalar — liste + yeni tarama formu + veri tazeliği uyarısı.

import Link from "next/link";

import { Baslik } from "@/components/baslik";
import { FreshnessNotice, LoadFailed, Pager, parseOffset } from "@/components/notices";
import { ScreeningForm, type ScreeningFormInitial } from "@/components/screening-form";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDateTime } from "@/lib/tarih";
import type { DatasetFreshness, ScreeningDetail, ScreeningList, ScreeningOverview } from "@/lib/screening";
import { STATUS_LABELS, TONE_CLASSES, isPartial, riskHeadline } from "@/lib/screening";

export const metadata = { title: "Taramalar" };

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function ScreeningsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; offset?: string; yeniden?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const canRun = user.role !== "auditor";
  const onlyQueue = params.view === "bekleyen";
  const offset = parseOffset(params.offset);
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (onlyQueue) query.set("needs_action", "true");
  const again = canRun && /^[0-9a-f-]{36}$/i.test(params.yeniden ?? "") ? params.yeniden : undefined;
  const [list, freshness, overview, previous] = await Promise.all([
    serverJson<ScreeningList>(`/screenings?${query}`),
    serverJson<DatasetFreshness>("/screenings/datasets"),
    serverJson<ScreeningOverview>("/screenings/overview"),
    again ? serverJson<ScreeningDetail>(`/screenings/${again}`) : Promise.resolve(null),
  ]);
  const hrefFor = (next: number) => {
    const target = new URLSearchParams();
    if (onlyQueue) target.set("view", "bekleyen");
    if (next > 0) target.set("offset", String(next));
    return target.size > 0 ? `/screenings?${target}` : "/screenings";
  };
  const n = (value: number | undefined) => (value === undefined ? "—" : value.toLocaleString("tr-TR"));

  return (
    <div className="page">
      <Baslik
        baslik="Taramalar"
        aciklama="Yaptırım, PEP ve MASAK dondurma listelerine karşı tarama. Sonuç vermeyen tarama hiçbir zaman temiz sayılmaz."
        sayilar={[
          { deger: n(overview?.pending), etiket: "karar bekleyen eşleşme", href: "/screenings?view=bekleyen" },
          { deger: n(overview?.failed), etiket: "sonuç vermeyen tarama", href: "/screenings?view=bekleyen" },
          { deger: n(overview?.confirmed), etiket: "onaylanmış eşleşme" },
          { deger: n(overview?.total), etiket: "tarama", href: "/screenings" },
        ]}
      />

      {/* Bayat veriyle yapılan tarama "temiz" görünür ama güvenilmezdir: uyarı sonuçlardan ÖNCE gösterilir. */}
      <FreshnessNotice freshness={freshness} />

      <div className="deck">
        <section className={`panel p-5 md:p-6 ${canRun ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12"}`} aria-labelledby="liste-baslik">
          <h2 id="liste-baslik" className="sr-only">
            {onlyQueue ? "İş bekleyen taramalar" : "Geçmiş taramalar"}
          </h2>
          <nav aria-label="Tarama süzgeci" className="tabs -mx-1 mb-3">
            <Link href="/screenings" aria-current={onlyQueue ? undefined : "page"} className="tab">
              Tümü
            </Link>
            <Link href="/screenings?view=bekleyen" aria-current={onlyQueue ? "page" : undefined} className="tab">
              İş bekleyen{overview !== null && ` (${n(overview.queue_total)})`}
            </Link>
          </nav>
          {onlyQueue && (
            <p className="mb-2 text-sm text-muted">Sonuç vermeyen ya da kararı bekleyen taramalar, en acil üstte.</p>
          )}
          {list === null ? (
            <LoadFailed what="Taramalar" />
          ) : list.items.length === 0 ? (
            <p className="py-6 text-sm text-muted">
              {onlyQueue ? "Karar bekleyen tarama yok." : offset > 0 ? "Bu sayfada tarama yok." : "Henüz tarama yapılmadı."}
            </p>
          ) : (
            <ul className="rows">
              {list.items.map((screening) => {
                const headline = riskHeadline(screening);
                return (
                  <li key={screening.id}>
                    <Link
                      href={`/screenings/${screening.id}`}
                      className="row-link -mx-3 flex flex-col gap-1.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold break-words">{screening.subject_name}</span>
                        <span className="block text-sm text-muted">
                          {formatDateTime(screening.created_at)} · {screening.subjects.length} özne ·{" "}
                          {isPartial(screening) ? "Yarım kaldı" : STATUS_LABELS[screening.status]}
                        </span>
                      </span>
                      <span className={`chip w-fit sm:max-w-[50%] ${TONE_CLASSES[headline.tone]}`}>{headline.text}</span>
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

        {canRun && (
          <section id="yeni" className="panel p-5 max-lg:order-first md:p-6 lg:col-span-5 xl:col-span-4" aria-labelledby="yeni-baslik">
            <h2 id="yeni-baslik" className="section-title mb-4">
              {previous ? "Yeniden tara" : "Yeni tarama"}
            </h2>
            {previous && (
              <p role="status" className="mb-4 rounded-card bg-warning-soft p-3.5 text-sm text-warning">
                Önceki taramanın özneleri dolduruldu. Vergi ya da kimlik numarası maskeli saklandığı için taşınmaz; gerekiyorsa
                yeniden yazın.
              </p>
            )}
            {again && previous === null && (
              <div className="mb-4">
                <LoadFailed what="Önceki tarama" />
              </div>
            )}
            <ScreeningForm key={previous?.id ?? "yeni"} initial={previous ? formInitial(previous) : undefined} />
          </section>
        )}
      </div>
    </div>
  );
}

function formInitial(screening: ScreeningDetail): ScreeningFormInitial | undefined {
  const [main, ...related] = screening.subjects;
  if (main === undefined) return undefined;
  const type = (value: string) => (value === "person" ? "person" : "company");
  return {
    name: main.name,
    type: type(main.type),
    country: main.country,
    related: related.map((r) => ({
      name: r.name,
      role: r.role === "ubo" || r.role === "shareholder" ? r.role : "officer",
      type: type(r.type),
      country: r.country,
    })),
  };
}
