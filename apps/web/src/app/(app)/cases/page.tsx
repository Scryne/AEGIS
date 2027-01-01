// Vaka kuyruğu (E3.2): karar bekleyen her konu, son tarihe göre en acil üstte.
//
// Özet şerit rolün sorusunu cevaplar: ne açık, ne gecikti, bana ne düştü, kime atanmadı.
// Kritik izleme alarmı vakayı kendisi açar (EDD işaretli); elle vaka varlık sayfasından açılır.

import { Baslik } from "@/components/baslik";
import Link from "next/link";

import { Pager, parseOffset } from "@/components/notices";
import { serverFetch } from "@/lib/server/backend";
import {
  SEVERITY_TONE,
  SOURCE_LABELS,
  STATUS_TONE,
  dueText,
  memberLabel,
  type CaseRow,
  type CaseSummary,
  type Member,
} from "@/lib/cases";
import { formatDay } from "@/lib/tarih";

export const metadata = { title: "Vakalar" };

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

const VIEWS = [
  { key: "open", label: "Açık", query: { status: "open" } },
  { key: "mine", label: "Bana atanan", query: { status: "open", mine: "true" } },
  { key: "overdue", label: "Süresi geçen", query: { status: "open", overdue: "true" } },
  { key: "decided", label: "Karara bağlanan", query: { status: "decided" } },
  { key: "all", label: "Tümü", query: { status: "all" } },
] as const;

type ViewKey = (typeof VIEWS)[number]["key"];

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; offset?: string }>;
}) {
  const params = await searchParams;
  const view: ViewKey = VIEWS.some((v) => v.key === params.view) ? (params.view as ViewKey) : "open";
  const current = VIEWS.find((v) => v.key === view)!;
  const offset = parseOffset(params.offset);
  const [res, membersRes] = await Promise.all([
    serverFetch(
      `/cases?${new URLSearchParams({ ...current.query, limit: String(PAGE_SIZE), offset: String(offset) })}`,
    ),
    serverFetch("/members"),
  ]);
  const data = res.ok ? ((await res.json()) as { items: CaseRow[]; total: number; summary: CaseSummary }) : null;
  const members = membersRes.ok ? ((await membersRes.json()) as Member[]) : null;

  const n = (value: number | undefined) => (value === undefined ? "—" : value.toLocaleString("tr-TR"));

  return (
    <div className="page">
      <Baslik
        baslik="Vakalar"
        aciklama="Karar gerektiren her konu bir vakadır. Yaptırım alarmı vakayı kendisi açar ve sıkılaştırılmış inceleme (EDD) listesini ekler; diğer vakalar varlık sayfasından açılır. Onay ve kapanış uyum görevlisinindir; her adım denetim izine yazılır."
        sayilar={[
          { deger: n(data?.summary.open), etiket: "açık vaka", href: "/cases?view=open" },
          { deger: n(data?.summary.overdue), etiket: "süresi geçen", href: "/cases?view=overdue" },
          { deger: n(data?.summary.mine), etiket: "bana atanan", href: "/cases?view=mine" },
          { deger: n(data?.summary.unassigned), etiket: "atanmamış" },
          { deger: n(data?.summary.edd_open), etiket: "EDD süren" },
        ]}
      />

      <section className="panel p-5 md:p-6" aria-label="Vaka listesi">
      <nav aria-label="Vaka görünümü" className="tabs -mx-1 mb-3">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={`/cases?view=${v.key}`}
            aria-current={view === v.key ? "page" : undefined}
            className="tab"
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {data === null ? (
        <p role="alert" className="text-sm text-danger">
          Vakalar yüklenemedi. Sayfayı yenileyin; sorun sürerse sistem yöneticinize haber verin.
        </p>
      ) : data.items.length === 0 ? (
        <div className="py-4">
          <p className="font-semibold">
            {view === "open" ? "Açık vaka yok." : "Bu görünümde vaka yok."}
          </p>
          <p className="mt-1 text-sm text-muted">
            İzleme kritik ya da yüksek dereceli bir fark bulduğunda vaka burada belirir.
          </p>
        </div>
      ) : (
        <ul className="rows">
          {data.items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/cases/${c.id}`}
                className="row-link -mx-3 grid gap-2 px-3 py-3.5 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`chip ${SEVERITY_TONE[c.severity]}`}
                    >
                      {c.severity_label}
                    </span>
                    <span className={`chip ${STATUS_TONE[c.status]}`}>
                      {c.status_label}
                    </span>
                    {c.edd && c.status !== "escalated" && (
                      <span className="chip chip-danger">
                        EDD
                      </span>
                    )}
                  </div>
                  <p className="font-semibold break-words">{c.title}</p>
                  <p className="truncate text-sm text-muted">
                    {c.entity_name ?? "(silinmiş kayıt)"} · {SOURCE_LABELS[c.source]} ·{" "}
                    {memberLabel(members, c.assignee_user_id)}
                  </p>
                </div>
                <div className="text-sm sm:text-right">
                  {c.status === "approved" || c.status === "closed" ? (
                    <span className="text-muted">
                      {c.status === "closed" ? "Kapandı" : "Onaylandı"}{" "}
                      {c.decided_at ? formatDay(c.decided_at) : ""}
                    </span>
                  ) : (
                    <span className={`chip ${c.overdue ? "chip-danger" : ""}`}>
                      {dueText(c.due_at)}
                    </span>
                  )}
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
          hrefFor={(next) => `/cases?view=${view}${next > 0 ? `&offset=${next}` : ""}`}
        />
      )}
      </section>
    </div>
  );
}
