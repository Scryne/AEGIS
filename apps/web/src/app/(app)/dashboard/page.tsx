import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Baslik } from "@/components/baslik";
import { BekleyenKuyruk, type KuyrukSatiri } from "@/components/bekleyen-kuyruk";
import { FreshnessNotice, LoadFailed } from "@/components/notices";
import { dueText, type CaseRow, type CaseSummary } from "@/lib/cases";
import type { Entity } from "@/lib/entities";
import { alignNames, compareFields, subjectEntityId } from "@/lib/eslesme";
import { elapsed } from "@/lib/metin";
import type { AuditEventPage } from "@/lib/reports";
import { ACTION_LABELS } from "@/lib/reports";
import type {
  MatchCandidate,
  DatasetFreshness,
  EntityState,
  Screening,
  ScreeningActivity,
  ScreeningDetail,
  ScreeningList,
  ScreeningOverview,
} from "@/lib/screening";
import { formatScore, riskHeadline } from "@/lib/screening";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser, ROLE_LABELS } from "@/lib/server/user";
import type { Role } from "@/lib/server/user";
import { formatDateOnly, formatDateTime } from "@/lib/tarih";

export const metadata: Metadata = { title: "Panel" };

// Panel — uyum görevlisinin güne başladığı ekran. Sıra DESIGN.md'deki ilkeyle aynı:
// önce durum (bayat veri, bekleyen iş), sonra ayrıntı (kuyruk, son taramalar, etkinlik),
// en son yönetim (ekip, ayarlar). Sayaçlar /screenings/overview'dan gelir (sayfa sınırı yok).
// Gelmeyen veri "0" ya da "kuyruk boş" diye okunmaz: her bölüm yüklenemediğini söyler.

interface Member {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
}

interface Setting {
  key: string;
  value: Record<string, unknown>;
}

const AUDIT_ROLES: Role[] = ["owner", "compliance_officer", "auditor"];

/** Günün tek cümlesi: en acil konu önce. Sonuç vermeyen tarama hiçbir zaman temiz sayılmaz. */
function statusLine(input: {
  failed: number;
  overdue: number;
  pending: number;
  openCases: number;
  missing: boolean;
  canDecide: boolean;
  canWrite: boolean;
}): { title: string; detail: string; href: string; action: string; calm: boolean } {
  if (input.overdue > 0) {
    return {
      title: `${input.overdue} vakanın süresi geçti.`,
      detail: "Süresi geçen vakalar önce ele alınmalı; her adım denetim izine yazılır.",
      href: "/cases?view=overdue",
      action: "Süresi geçenleri aç",
      calm: false,
    };
  }
  if (input.failed > 0) {
    return {
      title: `${input.failed} tarama sonuç vermedi.`,
      detail: "Bu müşteriler için sonuç YOK, temiz değil. Motor erişimi düzelince yeniden taranmalı.",
      href: "/screenings?view=bekleyen",
      action: "Taramaları aç",
      calm: false,
    };
  }
  if (input.pending > 0) {
    return {
      title: `${input.pending} eşleşme ${input.canDecide ? "kararınızı" : "karar"} bekliyor.`,
      detail: "Onaylama ve gerekçeyle eleme uyum görevlisinin ya da sahibin kararıdır; her karar izde kalır.",
      href: "/screenings?view=bekleyen",
      action: input.canDecide ? "İncelemeye başla" : "Eşleşmeleri aç",
      calm: false,
    };
  }
  if (input.missing) {
    return {
      title: "Günün durumu tam okunamadı.",
      detail: "Bazı sayılar yüklenemedi; bekleyen iş olmadığı anlamına gelmez. Sayfayı yenileyin.",
      href: "/screenings?view=bekleyen",
      action: "Taramaları aç",
      calm: false,
    };
  }
  if (input.openCases > 0) {
    return {
      title: `${input.openCases} açık vaka var.`,
      detail: "Süresi geçen yok. Kapanış uyum görevlisinin onayıyla yapılır.",
      href: "/cases",
      action: "Vakaları aç",
      calm: true,
    };
  }
  return {
    title: "Karar bekleyen konu yok.",
    detail: input.canWrite ? "Yeni müşteri için tarama başlatabilirsiniz." : "Geçmiş taramaları inceleyebilirsiniz.",
    href: "/screenings",
    action: input.canWrite ? "Tarama başlat" : "Taramaları aç",
    calm: true,
  };
}

/** Eşik bandı özeti: alt sınır · eleme · işaretleme; kiracı ayarı yoksa motor varsayılanı. */
function thresholdSummary(settings: Setting[]): string {
  const raw = (settings.find((s) => s.key === "screening.thresholds")?.value ?? {}) as Record<string, unknown>;
  const band = { candidate_cutoff: 0.5, auto_dismiss_below: 0.65, auto_flag_at: 0.85, ...raw };
  const f = (v: unknown) => (typeof v === "number" ? v.toFixed(2).replace(".", ",") : "—");
  const text = `${f(band.candidate_cutoff)} · ${f(band.auto_dismiss_below)} · ${f(band.auto_flag_at)}`;
  return raw && Object.keys(raw).length > 0 ? text : `${text} (varsayılan)`;
}


const ENTITY_STATES: { key: EntityState; label: string; dot: string }[] = [
  { key: "confirmed", label: "Eşleşmesi onaylı", dot: "bg-[#ff5b4a]" },
  { key: "pending", label: "Karar bekliyor", dot: "bg-[#ffb34d]" },
  { key: "no_result", label: "Son taraması sonuçsuz", dot: "shadow-[inset_0_0_0_1.5px_#fff]" },
  { key: "unscreened", label: "Hiç taranmadı", dot: "shadow-[inset_0_0_0_1.5px_#9b948a]" },
  { key: "dismissed", label: "Adayı elendi", dot: "bg-[#a69b8d]" },
  { key: "clear", label: "Eşleşme yok", dot: "bg-[#574f46]" },
];
const MAX_DOTS = 200;

/** Nokta başına varlık: 200'e kadar birebir, üstünde oranla; sıfır olmayan durum en az bir nokta alır. */
function dotsFor(entities: ScreeningActivity["entities"]): { per: number; dots: string[] } {
  const per = Math.max(1, Math.ceil(entities.total / MAX_DOTS));
  const dots = ENTITY_STATES.flatMap(({ key, dot }) =>
    new Array<string>(entities[key] === 0 ? 0 : Math.max(1, Math.round(entities[key] / per))).fill(dot),
  );
  return { per, dots };
}

function queueRow(screening: Screening, pending: MatchCandidate[], entityId: string | null, entity: Entity | null): KuyrukSatiri {
  const headline = riskHeadline(screening);
  const top = pending[0];
  const noResult = screening.status === "failed";
  const base = {
    id: screening.id,
    ad: screening.subject_name,
    baslik: headline.text,
    sure: elapsed(screening.created_at),
    puan: top ? formatScore(top.score) : null,
    sonucYok: noResult,
    acil: headline.tone === "danger",
  };
  if (top) {
    const subject = screening.subjects.find((x) => x.key === top.subject_key);
    return {
      ...base,
      onizleme: {
        tur: "aday",
        kaynak: top.datasets.join(", ") || "Liste adı yok",
        liste: top.caption,
        kelimeler: alignNames(top.subject_name, top.caption),
        alanlar: compareFields(subject, entity, top, entityId !== null && entity === null),
        digerAday: pending.length - 1,
      },
    };
  }
  if (noResult) return { ...base, onizleme: { tur: "sonuc-yok", neden: screening.error ?? "Neden kaydedilmemiş." } };
  return { ...base, onizleme: { tur: "okunamadi" } };
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const canReadAudit = AUDIT_ROLES.includes(user.role);
  const [overview, queue, recent, activity, freshness, audit, members, settings, cases] = await Promise.all([
    serverJson<ScreeningOverview>("/screenings/overview"),
    serverJson<ScreeningList>("/screenings?needs_action=true&limit=5"),
    serverJson<ScreeningList>("/screenings?limit=6"),
    serverJson<ScreeningActivity>("/screenings/activity?days=14"),
    serverJson<DatasetFreshness>("/screenings/datasets"),
    canReadAudit ? serverJson<AuditEventPage>("/audit/events?limit=6") : Promise.resolve(null),
    serverJson<Member[]>("/members"),
    serverJson<Setting[]>("/settings"),
    serverJson<{ items: CaseRow[]; summary: CaseSummary }>("/cases?status=open&limit=5"),
  ]);
  const canDecide = user.role === "owner" || user.role === "compliance_officer";
  const rows = await Promise.all(
    (queue?.items ?? []).map(async (screening) => {
      const detail = screening.summary.pending > 0 ? await serverJson<ScreeningDetail>(`/screenings/${screening.id}`) : null;
      const waiting = (detail?.candidates ?? []).filter((c) => c.decision === "pending").sort((a, b) => b.score - a.score);
      const subject = screening.subjects.find((x) => x.key === waiting[0]?.subject_key);
      const entityId = subjectEntityId(subject, screening.entity_id);
      const entity = entityId !== null ? await serverJson<Entity>(`/entities/${entityId}`) : null;
      return queueRow(screening, waiting, entityId, entity);
    }),
  );

  const pending = overview?.pending ?? 0;
  const failed = overview?.failed ?? 0;
  const openCases = cases?.summary.open ?? 0;
  const overdue = cases?.summary.overdue ?? 0;
  const status = statusLine({
    failed,
    overdue,
    pending,
    openCases,
    missing: overview === null || cases === null,
    canDecide,
    canWrite: user.role !== "auditor",
  });
  const n = (value: number | undefined) => (value === undefined ? "—" : value.toLocaleString("tr-TR"));
  const unread = (ok: boolean, text: string) => (ok ? text : `${text} (yüklenemedi)`);
  const peak = Math.max(1, ...(activity?.daily ?? []).map((d) => d.total));
  const distribution = activity && activity.entities.total > 0 ? dotsFor(activity.entities) : null;

  return (
    <div className="page">
      <Baslik
        buyuk
        ust={today()}
        baslik={status.title}
        aciklama={status.detail}
        eylem={
          <Link href={status.href} className="btn-primary">
            {status.action}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        }
        sayilar={[
          { deger: n(overview?.pending), etiket: unread(overview !== null, "karar bekleyen eşleşme"), href: "/screenings?view=bekleyen" },
          { deger: n(overview?.confirmed), etiket: unread(overview !== null, "onaylanmış eşleşme"), href: "/screenings" },
          {
            deger: n(cases?.summary.open),
            etiket: unread(cases !== null, overdue > 0 ? `açık vaka, ${overdue} tanesi gecikti` : "açık vaka"),
            href: "/cases",
          },
          { deger: n(activity?.entities.total), etiket: unread(activity !== null, "kayıtlı varlık"), href: "/entities" },
          {
            deger: n(overview?.total),
            etiket: unread(overview !== null, failed > 0 ? `tarama, ${failed} tanesi sonuçsuz` : "tarama"),
            href: "/screenings",
          },
        ]}
      />

      <FreshnessNotice freshness={freshness} />

      <div className="deck">
        {queue === null ? (
          <section className="panel p-5 md:p-6 lg:col-span-12">
            <h2 className="section-title mb-3">Sizi bekleyenler</h2>
            <LoadFailed what="İnceleme kuyruğu" />
          </section>
        ) : rows.length === 0 ? (
          <section className="panel p-5 md:p-6 lg:col-span-12">
            <h2 className="section-title mb-2">Sizi bekleyenler</h2>
            <p className="text-sm text-muted">
              Karar bekleyen ya da sonuçsuz kalan tarama yok.{" "}
              {user.role !== "auditor" && (
                <Link href="/screenings" className="link">
                  Yeni müşteri tarayın
                </Link>
              )}
            </p>
          </section>
        ) : (
          <BekleyenKuyruk satirlar={rows} toplam={queue.total} kararVerir={canDecide} />
        )}

        <section className="panel bg-night-raised p-5 text-white md:p-6 lg:col-span-4 lg:self-stretch" aria-labelledby="dagilim-baslik">
          <h2 id="dagilim-baslik" className="section-title text-white">
            Kayıtlı varlıklar ne durumda?
          </h2>
          {activity === null ? (
            <p role="alert" className="mt-3 text-sm text-[#ffb4aa]">
              Dağılım yüklenemedi; bu, kayıt olmadığı anlamına gelmez. Sayfayı yenileyin.
            </p>
          ) : distribution === null ? (
            <p className="mt-3 text-sm text-night-muted">Henüz kayıtlı varlık yok.</p>
          ) : (
            <>
              <div aria-hidden="true" className="my-5 grid grid-cols-20 gap-[5px]">
                {distribution.dots.map((dot, i) => (
                  <i key={i} className={`aspect-square max-w-4 rounded-full ${dot}`} />
                ))}
              </div>
              <dl className="grid gap-x-5 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {ENTITY_STATES.map((state) => (
                  <div key={state.key} className="flex items-baseline gap-2">
                    <i aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${state.dot}`} />
                    <dt className="text-night-muted">{state.label}</dt>
                    <dd className="ml-auto font-semibold">{activity.entities[state.key].toLocaleString("tr-TR")}</dd>
                  </div>
                ))}
              </dl>
              {distribution.per > 1 && (
                <p className="mt-4 text-xs text-night-muted">Her nokta yaklaşık {distribution.per.toLocaleString("tr-TR")} varlık.</p>
              )}
            </>
          )}
        </section>

        <section className="panel flex flex-col p-5 md:p-6 lg:col-span-8 lg:self-stretch" aria-labelledby="gunluk-baslik">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="gunluk-baslik" className="section-title">
              Son 14 gün
            </h2>
            <p className="text-sm text-muted">Günlük tarama; taralı kısım sonuç vermeyenler</p>
          </div>
          {activity === null ? (
            <div className="mt-3">
              <LoadFailed what="Günlük tarama sayıları" />
            </div>
          ) : (
            <>
              <div aria-hidden="true" className="mt-5 flex h-52 items-end gap-1.5 md:gap-2 lg:h-auto lg:min-h-48 lg:flex-1">
                {activity.daily.map((d, i) => {
                  const last = i === activity.daily.length - 1;
                  return (
                    <div key={d.day} className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 text-xs ${last ? "font-bold text-fg" : "text-muted"}`}>
                      <span>{d.total > 0 ? d.total : ""}</span>
                      <span
                        className={`flex w-full flex-col overflow-hidden rounded-[10px] ${last ? "bg-accent" : "bg-[#cfc8be]"}`}
                        style={{ height: d.total === 0 ? "3px" : `${Math.max(6, (d.total / peak) * 78)}%` }}
                      >
                        {d.failed > 0 && <span className="unknown" style={{ height: `${(d.failed / d.total) * 100}%` }} />}
                      </span>
                      <span className={`whitespace-nowrap ${i % 2 === 0 ? "max-sm:invisible" : ""} ${last ? "max-sm:-ml-3" : ""}`}>{last ? "Bugün" : Number(d.day.slice(8))}</span>
                    </div>
                  );
                })}
              </div>
              <table className="sr-only">
                <caption>Gün gün tarama sayısı</caption>
                <thead>
                  <tr>
                    <th>Gün</th>
                    <th>Tarama</th>
                    <th>Sonuç vermeyen</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.daily.map((d) => (
                    <tr key={d.day}>
                      <td>{formatDateOnly(d.day)}</td>
                      <td>{d.total}</td>
                      <td>{d.failed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>

        <div className="flex flex-col gap-3 lg:col-span-5 lg:self-stretch">
          <section className="panel p-5 md:p-6" aria-labelledby="vaka-baslik">
            <SectionHead id="vaka-baslik" title="Vakalar" href="/cases" link="Hepsi" />
            {cases === null ? (
              <LoadFailed what="Vakalar" />
            ) : cases.items.length === 0 ? (
              <p className="text-sm text-muted">Açık vaka yok.</p>
            ) : (
              <ul className="rows">
                {cases.items.map((c) => (
                  <li key={c.id}>
                    <Link href={`/cases/${c.id}`} className="row-link -mx-2 flex items-center justify-between gap-3 px-2 py-2.5">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{c.title}</span>
                        <span className="block truncate text-sm text-muted">{c.entity_name ?? "(silinmiş kayıt)"}</span>
                      </span>
                      <span className={`chip shrink-0 ${c.overdue ? "chip-danger" : ""}`}>{dueText(c.due_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel flex-1 p-5 md:p-6" aria-labelledby="liste-baslik">
            <h2 id="liste-baslik" className="section-title mb-3">
              Listeler ne kadar taze?
            </h2>
            {freshness === null ? (
              <LoadFailed what="Liste durumu" />
            ) : freshness.datasets.length === 0 ? (
              <p className="text-sm text-muted">Liste senkronu henüz çalışmadı.</p>
            ) : (
              <ul className="rows">
                {freshness.datasets.map((d) => (
                  <li key={d.name} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold" title={d.title ?? d.name}>
                        {d.title ?? d.name}
                      </span>
                      <span className="block text-sm text-muted">
                        {d.entity_count === null ? "Kayıt sayısı bilinmiyor" : `${d.entity_count.toLocaleString("tr-TR")} kayıt`}
                      </span>
                    </span>
                    <span className={`chip shrink-0 ${d.age_hours === null ? "chip-neutral" : d.stale ? "chip-warning" : "chip-success"}`}>
                      {d.age_hours === null ? "Tarihi yok" : d.age_hours < 1 ? "1 saatten yeni" : `${Math.floor(d.age_hours)} saatlik`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="panel p-5 md:p-6 lg:col-span-7 lg:self-stretch" aria-labelledby="son-baslik">
          <SectionHead id="son-baslik" title="Son taramalar" href="/screenings" link="Hepsi" />
          {recent === null ? (
            <LoadFailed what="Son taramalar" />
          ) : recent.items.length === 0 ? (
            <p className="text-sm text-muted">Henüz tarama yapılmadı.</p>
          ) : (
            <ul className="rows">
              {recent.items.map((screening) => {
                const headline = riskHeadline(screening);
                return (
                  <li key={screening.id}>
                    <Link href={`/screenings/${screening.id}`} className="row-link -mx-2 block px-2 py-2.5">
                      <span className="block truncate font-semibold">{screening.subject_name}</span>
                      <span className={`block text-sm ${HEADLINE_TEXT[headline.tone]}`}>{headline.text}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {canReadAudit && (
          <section className="panel p-5 md:p-6 lg:col-span-6 lg:self-stretch" aria-labelledby="iz-baslik">
            <SectionHead id="iz-baslik" title="Denetim izi" href="/audit" link="Tamamı" />
            {audit === null ? (
              <LoadFailed what="Son etkinlik" />
            ) : audit.items.length === 0 ? (
              <p className="text-sm text-muted">Henüz kayıtlı eylem yok.</p>
            ) : (
              <ul className="rows">
                {audit.items.map((event) => (
                  <li key={event.id} className="flex items-baseline justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block font-semibold">{ACTION_LABELS[event.action] ?? event.action}</span>
                      {event.actor_label !== null && <span className="block truncate text-sm text-muted">{event.actor_label}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-muted">{formatDateTime(event.occurred_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className={`panel p-5 md:p-6 lg:self-stretch ${canReadAudit ? "lg:col-span-3" : "lg:col-span-6"}`} aria-labelledby="ekip-baslik">
          <h2 id="ekip-baslik" className="section-title mb-3">
            Ekip
          </h2>
          {members === null && <LoadFailed what="Ekip" />}
          <ul className="rows">
            {(members ?? []).map((m) => (
              <li key={m.user_id} className="py-2.5">
                <span className="block truncate font-semibold">{m.full_name ?? m.email}</span>
                <span className="block text-sm text-muted">{ROLE_LABELS[m.role as Role] ?? m.role}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`panel p-5 md:p-6 lg:self-stretch ${canReadAudit ? "lg:col-span-3" : "lg:col-span-6"}`} aria-labelledby="ayar-baslik">
          <SectionHead id="ayar-baslik" title="Kurum ayarları" href="/settings" link={canDecide ? "Düzenle" : "Görüntüle"} />
          <dl className="rows">
            <div className="py-2.5">
              <dt className="text-sm text-muted">Eşikler: alt sınır, eleme, acil</dt>
              <dd className="font-semibold">{settings === null ? "Yüklenemedi" : thresholdSummary(settings)}</dd>
            </div>
            <div className="py-2.5">
              <dt className="text-sm text-muted">Olumsuz haber (beta)</dt>
              <dd className="font-semibold">
                {settings === null
                  ? "Yüklenemedi"
                  : settings.find((s) => s.key === "adverse_media_beta")?.value?.enabled === true
                    ? "Açık"
                    : "Kapalı"}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

const HEADLINE_TEXT = { danger: "text-danger", warning: "text-warning", success: "text-success", neutral: "text-muted" } as const;

function today(): string {
  return new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "Europe/Istanbul" });
}

function SectionHead({ id, title, href, link }: { id: string; title: string; href: string; link: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id={id} className="section-title">
        {title}
      </h2>
      <Link href={href} className="link text-sm">
        {link}
        <span className="sr-only">: {title}</span>
      </Link>
    </div>
  );
}
