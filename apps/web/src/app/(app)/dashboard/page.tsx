import { ArrowRight, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FreshnessNotice, LoadFailed } from "@/components/notices";
import { StatTile } from "@/components/stat-tile";
import type { CaseSummary } from "@/lib/cases";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser, ROLE_LABELS } from "@/lib/server/user";
import type { Role } from "@/lib/server/user";
import type { EntityList } from "@/lib/entities";
import type { AuditEventPage } from "@/lib/reports";
import { ACTION_LABELS } from "@/lib/reports";
import type { DatasetFreshness, ScreeningList, ScreeningOverview } from "@/lib/screening";
import { TONE_CLASSES, riskHeadline } from "@/lib/screening";
import { formatDateTime } from "@/lib/tarih";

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

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const canReadAudit = AUDIT_ROLES.includes(user.role);
  const [overview, queue, recent, entities, freshness, audit, members, settings, cases] = await Promise.all([
    serverJson<ScreeningOverview>("/screenings/overview"),
    serverJson<ScreeningList>("/screenings?needs_action=true&limit=6"),
    serverJson<ScreeningList>("/screenings?limit=6"),
    serverJson<EntityList>("/entities?limit=1"),
    serverJson<DatasetFreshness>("/screenings/datasets"),
    canReadAudit ? serverJson<AuditEventPage>("/audit/events?limit=6") : Promise.resolve(null),
    serverJson<Member[]>("/members"),
    serverJson<Setting[]>("/settings"),
    serverJson<{ summary: CaseSummary }>("/cases?status=open&limit=1"),
  ]);
  const canWriteSettings = user.role === "owner" || user.role === "compliance_officer";

  const pending = overview?.pending ?? 0;
  const confirmed = overview?.confirmed ?? 0;
  const failed = overview?.failed ?? 0;
  const openCases = cases?.summary.open ?? 0;
  const overdue = cases?.summary.overdue ?? 0;
  const status = statusLine({
    failed,
    overdue,
    pending,
    openCases,
    missing: overview === null || cases === null,
    canDecide: canWriteSettings,
    canWrite: user.role !== "auditor",
  });

  return (
    <div className="page space-y-6">
      <h1 className="page-title">Panel</h1>

      <section
        aria-label="Günün durumu"
        className="flex flex-col gap-4 rounded-card bg-ink p-5 text-ink-fg sm:flex-row sm:items-center sm:justify-between md:p-6"
      >
        <div className="flex min-w-0 gap-3.5">
          <ShieldAlert
            aria-hidden="true"
            strokeWidth={1.75}
            className={`mt-0.5 size-6 shrink-0 ${status.calm ? "text-ink-muted" : "text-seal"}`}
          />
          <div className="min-w-0">
            <p className="text-lg leading-snug font-semibold text-balance">{status.title}</p>
            <p className="mt-1 max-w-prose text-sm text-ink-muted">{status.detail}</p>
          </div>
        </div>
        <Link
          href={status.href}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-md bg-seal px-4 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
        >
          {status.action}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>

      <FreshnessNotice freshness={freshness} />

      {/* Beş kutucuk: dar ekranda iki sütun, beşincisi tek başına yarım satırda kalmasın diye satırı doldurur. */}
      <section
        aria-label="Özet"
        className="grid grid-cols-2 gap-3 lg:grid-cols-5 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2"
      >
        <StatTile
          label="İnceleme bekleyen"
          value={overview === null ? "—" : pending}
          hint={overview === null ? "Yüklenemedi" : pending > 0 ? "Karar verilmemiş eşleşme" : "Bekleyen eşleşme yok"}
          tone={pending > 0 ? "warning" : "neutral"}
          href="/screenings?view=bekleyen"
        />
        <StatTile
          label="Onaylanmış eşleşme"
          value={overview === null ? "—" : confirmed}
          hint={overview === null ? "Yüklenemedi" : "İnsan kararıyla"}
          tone={confirmed > 0 ? "danger" : "neutral"}
          href="/screenings"
        />
        <StatTile
          label="Açık vaka"
          value={cases === null ? "—" : openCases}
          hint={cases === null ? "Yüklenemedi" : overdue > 0 ? `${overdue} tanesinin süresi geçti` : "Süresi geçen yok"}
          tone={overdue > 0 ? "danger" : "neutral"}
          href="/cases"
        />
        <StatTile
          label="Kayıtlı varlık"
          value={entities?.total ?? "—"}
          hint={entities === null ? "Yüklenemedi" : "Şirket ve kişi"}
          href="/entities"
        />
        <StatTile
          label="Tarama"
          value={overview?.total ?? "—"}
          hint={overview === null ? "Yüklenemedi" : failed > 0 ? `${failed} tanesi sonuç vermedi` : "Sonuçsuz kalan yok"}
          tone={failed > 0 ? "danger" : "neutral"}
          href="/screenings"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-6">
          <section className="panel">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="eyebrow">İnceleme kuyruğu</h2>
              <span className="font-mono text-xs text-muted">{queue?.total ?? "—"}</span>
            </div>
            {queue === null ? (
              <div className="px-5 py-4">
                <LoadFailed what="İnceleme kuyruğu" />
              </div>
            ) : queue.items.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">
                Karar bekleyen eşleşme yok. Yeni bir müşteri için{" "}
                <Link href="/screenings" className="text-primary underline underline-offset-2">
                  tarama başlatın
                </Link>
                .
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {queue.items.map((screening) => {
                  const headline = riskHeadline(screening);
                  return (
                    <li key={screening.id}>
                      <Link href={`/screenings/${screening.id}`} className="row-link px-5 py-3">
                        <div className={`rail rail-${headline.tone}`}>
                          <div className="truncate text-sm font-medium text-fg">{screening.subject_name}</div>
                          <div className="mt-0.5 text-xs text-muted">
                            {headline.text} · <span className="font-mono">{formatDateTime(screening.created_at)}</span>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {canReadAudit && (
            <section className="panel">
              <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                <h2 className="eyebrow">Son etkinlik</h2>
                <Link href="/audit" className="inline-flex min-h-6 items-center text-xs font-medium text-primary underline-offset-2 hover:underline">
                  Denetim izinin tamamı
                </Link>
              </div>
              {audit === null ? (
                <div className="px-5 py-4">
                  <LoadFailed what="Son etkinlik" />
                </div>
              ) : audit.items.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">Henüz kayıtlı eylem yok.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {audit.items.map((event) => (
                    <li key={event.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                      <span className="min-w-0 truncate text-fg">
                        {ACTION_LABELS[event.action] ?? event.action}
                        {event.actor_label !== null && (
                          <span className="text-muted"> · {event.actor_label}</span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted">{formatDateTime(event.occurred_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <section className="panel">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="eyebrow">Son taramalar</h2>
            </div>
            {recent === null ? (
              <div className="px-5 py-4">
                <LoadFailed what="Son taramalar" />
              </div>
            ) : recent.items.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Henüz tarama yapılmadı.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recent.items.map((screening) => {
                  const headline = riskHeadline(screening);
                  return (
                    <li key={screening.id}>
                      <Link href={`/screenings/${screening.id}`} className="row-link px-5 py-3">
                        <span className="block truncate text-sm text-fg">{screening.subject_name}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2">
                          <span className={`rounded border px-1.5 py-0.5 text-xs ${TONE_CLASSES[headline.tone]}`}>
                            {headline.text}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel p-5">
            <h2 className="eyebrow mb-3">Ekip</h2>
            {members === null && <LoadFailed what="Ekip" />}
            <ul className="divide-y divide-border">
              {(members ?? []).map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-fg">{m.full_name ?? m.email}</span>
                  <span className="shrink-0 text-muted">{ROLE_LABELS[m.role as Role] ?? m.role}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="eyebrow">Kurum ayarları</h2>
              <Link href="/settings" className="inline-flex min-h-8 items-center text-xs text-primary hover:underline">
                {canWriteSettings ? "Düzenle" : "Görüntüle"}
              </Link>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Tarama eşik bandı</dt>
                <dd className="font-mono text-xs text-fg tabular-nums">{settings === null ? "Yüklenemedi" : thresholdSummary(settings)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Olumsuz haber (beta)</dt>
                <dd className="text-fg">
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
    </div>
  );
}
