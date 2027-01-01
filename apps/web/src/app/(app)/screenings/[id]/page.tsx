// Tarama incelemesi: solda adaylar, ortada iki kaydın karşılaştırması, sağda puan ve karar.
// Seçili aday adreste (`?aday=`) durur; bağlantı paylaşılınca aynı aday açılır.

import { ArrowUpRight, Link2, Link2Off } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdayGezinme } from "@/components/aday-gezinme";
import { AutoRefresh } from "@/components/auto-refresh";
import { Baslik } from "@/components/baslik";
import { AdHizasi, EsikBandi, PuanHalkasi } from "@/components/esleme-parcalari";
import { BulguEkle, GerekceProvider } from "@/components/gerekce";
import { MatchReview } from "@/components/match-review";
import { LoadFailed } from "@/components/notices";
import { RescreenButton } from "@/components/rescreen-button";
import type { Entity } from "@/lib/entities";
import type { ComparedField, FieldState } from "@/lib/eslesme";
import {
  FIELD_STATE_LABELS,
  alignNames,
  compareFields,
  countStates,
  effectText,
  findingSentence,
  ourValue,
  subjectEntityId,
} from "@/lib/eslesme";
import type { MatchCandidate, ScreeningDetail, ScreeningList, SubjectSnapshot } from "@/lib/screening";
import {
  BAND_LABELS,
  DECISION_LABELS,
  STATUS_LABELS,
  TONE_CLASSES,
  featureLabel,
  formatScore,
  formatThresholds,
  isPartial,
  riskHeadline,
  roleLabel,
  schemaLabel,
  topicLabel,
} from "@/lib/screening";
import { serverFetch, serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDateOnly, formatDateTime, formatTimestamp } from "@/lib/tarih";

export const metadata = { title: "Tarama sonucu" };

export const dynamic = "force-dynamic";

/** Koşunun neden sonuç vermediği; hepsi mi yoksa bazı özneler mi taranamadı ayrı söylenir. */
function failureText(screening: ScreeningDetail): string {
  const reason = (screening.error ?? "Neden kaydedilmemiş").replace(/[.\s]*$/, ".");
  return isPartial(screening)
    ? `${reason} Taranamayan özneler için sonuç YOKTUR; "Taranan özneler" bölümünde işaretlidir. Dosya yeniden taranmadan tamamlanmış sayılmaz.`
    : `${reason} Bu kayıt bir tarama sonucu DEĞİLDİR; hiçbir liste kontrol edilemedi. Taramayı yeniden başlatın.`;
}

/** Koşudaki listelerin sürümü ve yayın tarihi. */
function datasetVersions(versions: ScreeningDetail["dataset_versions"]): string {
  return (
    Object.entries(versions)
      .map(([name, info]) => {
        const day = info.last_export_at ? formatDateOnly(info.last_export_at.slice(0, 10)) : "tarihi bilinmiyor";
        return `${name}@${info.version ?? "?"} (${day})`;
      })
      .join(", ") || "kayıtlı sürüm yok"
  );
}

const DECISION_TONE: Record<MatchCandidate["decision"], string> = {
  pending: "chip-warning",
  confirmed: "chip-danger",
  dismissed: "chip-neutral",
};

function CandidateList({
  candidates,
  selected,
  hrefFor,
}: {
  candidates: MatchCandidate[];
  selected: string;
  hrefFor: (c: MatchCandidate) => string;
}) {
  return (
    <ul className="flex gap-1.5 max-xl:overflow-x-auto xl:flex-col">
      {candidates.map((c) => (
        <li key={c.id} className="max-xl:w-60 max-xl:shrink-0">
          <Link
            href={hrefFor(c)}
            scroll={false}
            aria-current={c.id === selected ? "true" : undefined}
            className="grid h-full grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 rounded-card border-[1.5px] border-transparent p-2.5 transition-colors hover:bg-subtle aria-[current]:border-accent aria-[current]:bg-[#fff6f1]"
          >
            <span className="display text-[1.3125rem]">{formatScore(c.score)}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold" title={c.caption}>
                {c.caption}
              </span>
              <span className={`block truncate text-xs ${c.decision === "pending" ? "text-warning" : c.decision === "confirmed" ? "text-danger" : "text-muted"}`}>
                {c.decision === "pending" && c.flagged ? "Acil inceleme" : DECISION_LABELS[c.decision]}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const LINE: Record<FieldState, string> = {
  same: "border-solid border-success",
  similar: "border-solid border-success",
  different: "border-dashed border-danger",
  unknown: "border-dotted border-[#a9a196]",
};
const STATE_TEXT: Record<FieldState, string> = {
  same: "text-success",
  similar: "text-success",
  different: "text-danger",
  unknown: "text-muted",
};

const COLUMNS = "grid grid-cols-2 gap-1.5 md:grid-cols-[minmax(0,1fr)_7.75rem_minmax(0,1fr)] md:gap-2";

function Middle({ state, children }: { state: FieldState; children?: React.ReactNode }) {
  return (
    <div className="relative flex items-center justify-center max-md:order-first max-md:col-span-2 max-md:pt-1.5">
      <span aria-hidden="true" className={`absolute top-1/2 -right-2 -left-2 border-t-2 max-md:hidden ${LINE[state]}`} />
      <span className="relative flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pr-1 pl-2.5 text-xs font-semibold">
        <span className={`${STATE_TEXT[state]} ${children ? "" : "pr-1.5"}`}>{FIELD_STATE_LABELS[state]}</span>
        {children}
      </span>
    </div>
  );
}

function FieldRow({ field, canDecide }: { field: ComparedField; canDecide: boolean }) {
  return (
    <li className={COLUMNS}>
      <div className="rounded-card bg-surface px-4 py-2.5 md:px-5">
        <span className="block text-sm text-muted">{field.label}</span>
        <span className="block font-semibold break-words">{ourValue(field)}</span>
      </div>
      <Middle state={field.state}>{canDecide && <BulguEkle sentence={findingSentence(field)} label={field.label} />}</Middle>
      <div className="rounded-card bg-night-raised px-4 py-2.5 md:px-5 text-white">
        <span className="block text-sm text-night-muted">{effectText(field.effect)}</span>
        <span className="block font-semibold break-words">{field.theirs ?? "Listede yok"}</span>
      </div>
    </li>
  );
}

function Comparison({
  candidate,
  subject,
  fields,
  words,
  name,
  canDecide,
  entityUnread,
}: {
  entityUnread: boolean;
  candidate: MatchCandidate;
  subject: SubjectSnapshot | undefined;
  fields: ComparedField[];
  words: ReturnType<typeof alignNames>;
  name: FieldState;
  canDecide: boolean;
}) {
  const features = Object.entries(candidate.features)
    .filter(([, weight]) => weight !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const isPerson = subject?.type === "person";
  return (
    <div className="min-w-0 space-y-1.5">
      {entityUnread && (
        <p role="alert" className="rounded-card bg-danger-soft px-4 py-3 text-sm text-danger md:px-5">
          Kütük kaydı yüklenemedi; karşılaştırma eksik. Karar vermeden önce sayfayı yenileyin.
        </p>
      )}
      <div className={COLUMNS}>
        <div className="rounded-[1.25rem] bg-surface p-4 md:p-5">
          <p className="text-sm text-muted">{roleLabel(candidate.subject_role, isPerson)}</p>
          <h2 className="section-title break-words">{candidate.subject_name}</h2>
        </div>
        <Middle state={name}>
          {canDecide && (
            <BulguEkle
              label="Ad"
              sentence={`Ad: kayıtta ${candidate.subject_name}, listede ${candidate.caption} (${FIELD_STATE_LABELS[name].toLocaleLowerCase("tr-TR")}).`}
            />
          )}
        </Middle>
        <div className="rounded-[1.25rem] bg-night-raised p-4 md:p-5 text-white">
          <p className="text-sm break-words text-night-muted">{candidate.datasets.join(", ") || "Liste adı yok"}</p>
          <h2 className="section-title break-words text-white">{candidate.caption}</h2>
          <p className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip bg-white/15 text-white">{schemaLabel(candidate.schema_type)}</span>
            {[...new Set(candidate.topics.map(topicLabel))].map((topic) => (
              <span key={topic} className="chip chip-danger">
                {topic}
              </span>
            ))}
          </p>
        </div>
      </div>
      <ul className="space-y-1.5">
        {fields.map((field) => (
          <FieldRow key={field.key} field={field} canDecide={canDecide} />
        ))}
      </ul>

      <div className="grid gap-1.5 pt-1.5 md:grid-cols-2 md:gap-2">
        <section className="rounded-[1.25rem] bg-surface p-5">
          <h3 className="mb-3 font-semibold">Adlar sözcük sözcük</h3>
          <AdHizasi words={words} ours={candidate.subject_name} theirs={candidate.caption} />
        </section>
        <section className="rounded-[1.25rem] bg-surface p-5">
          <h3 className="mb-2 font-semibold">Neden eşleşti</h3>
          {features.length === 0 ? (
            <p className="text-sm text-muted">Motor ayrıntı vermedi.</p>
          ) : (
            <ul className="rows text-sm">
              {features.map(([key, weight]) => (
                <li key={key} className={`flex justify-between gap-3 py-1.5 ${weight < 0 ? "text-warning" : ""}`} title={key}>
                  <span>{featureLabel(key)}</span>
                  <span className="font-semibold">
                    {weight > 0 ? "+" : ""}
                    {formatScore(weight)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1.5 pt-1 text-sm text-muted">
        {candidate.source_url !== null ? (
          <a href={candidate.source_url} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1">
            Kaynak kaydını aç
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        ) : (
          <span>Kaynak bağlantısı yok</span>
        )}
        <span className="break-all">{candidate.external_id}</span>
      </p>
    </div>
  );
}

export default async function ScreeningDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aday?: string }>;
}) {
  const [{ id }, { aday }] = await Promise.all([params, searchParams]);
  const user = await getCurrentUser();
  const [res, queue] = await Promise.all([
    serverFetch(`/screenings/${id}`),
    serverJson<ScreeningList>("/screenings?needs_action=true&limit=6"),
  ]);
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error("Tarama yüklenemedi.");
  const screening = (await res.json()) as ScreeningDetail;

  // Karar yetkisi: analist dosyayı hazırlar, kararı uyumdan sorumlu rol verir.
  const canDecide = user.role === "owner" || user.role === "compliance_officer";
  const canRun = user.role !== "auditor";
  const headline = riskHeadline(screening);
  const inProgress = screening.status === "queued" || screening.status === "running";
  const byScore = (a: MatchCandidate, b: MatchCandidate) => b.score - a.score;
  const pending = screening.candidates.filter((c) => c.decision === "pending").sort(byScore);
  const decided = screening.candidates.filter((c) => c.decision !== "pending").sort(byScore);
  const confirmed = decided.filter((c) => c.decision === "confirmed");
  const ordered = [...pending, ...decided];
  const selected = ordered.find((c) => c.id === aday) ?? ordered[0];
  const hrefFor = (c: MatchCandidate) => `/screenings/${screening.id}?aday=${c.id}`;
  const others = (queue?.items ?? []).filter((s) => s.id !== screening.id).slice(0, 5);

  const subject = selected && screening.subjects.find((s) => s.key === selected.subject_key);
  const entityId = subjectEntityId(subject, screening.entity_id);
  const entity = entityId ? await serverJson<Entity>(`/entities/${entityId}`) : null;
  const words = selected ? alignNames(selected.subject_name, selected.caption) : [];
  const fields = selected ? compareFields(subject, entity, selected, entityId !== null && entity === null) : [];
  const counts = countStates(fields, words);
  const index = selected ? ordered.indexOf(selected) : 0;
  const nextPending = selected ? pending.find((c) => c.id !== selected.id) : undefined;
  const question = subject?.type === "person" ? "Bu iki kayıt aynı kişi mi?" : "Bu iki kayıt aynı şirket mi?";

  return (
    <div className="page">
      <AutoRefresh active={inProgress} />
      <Baslik
        geri={{ href: "/screenings", etiket: "Taramalar" }}
        ust={
          <>
            {screening.subject_name} · {formatTimestamp(screening.created_at)} ·{" "}
            {isPartial(screening) ? "Yarım kaldı" : STATUS_LABELS[screening.status]}
            {screening.duration_ms !== null &&
              ` · ${(screening.duration_ms / 1000).toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sn`}
          </>
        }
        baslik={selected?.decision === "pending" ? question : headline.text}
        sag={
          selected ? (
            <dl className="mr-2 flex gap-5 md:text-right">
              {[
                [counts.matching, "tutuyor"],
                [counts.different, "tutmuyor"],
                [counts.unknown, "bilinmiyor"],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col">
                  <dd className="display order-first text-[1.75rem] leading-tight">{value}</dd>
                  <dt className="text-sm text-night-muted">{label}</dt>
                </div>
              ))}
            </dl>
          ) : undefined
        }
        eylem={
          <>
            {screening.entity_id !== null && (
              <Link href={`/entities/${screening.entity_id}`} className="btn-glass">
                Varlık dosyası
              </Link>
            )}
            {canRun && screening.status === "completed" && (
              <RescreenButton
                screeningId={screening.id}
                entityId={screening.entity_id}
                subjects={screening.subjects}
                className="btn-glass"
              />
            )}
          </>
        }
      />

      {screening.status === "failed" && (
        <section role="alert" className="panel flex flex-col gap-4 bg-danger-soft p-5 text-danger md:flex-row md:items-center md:justify-between md:p-6">
          <div className="min-w-0">
            <p className="section-title text-danger">{headline.text}</p>
            <p className="mt-1 max-w-[80ch] text-sm break-words">{failureText(screening)}</p>
          </div>
          {canRun && <RescreenButton screeningId={screening.id} entityId={screening.entity_id} subjects={screening.subjects} />}
        </section>
      )}
      {inProgress && (
        <p role="status" className="panel unknown p-5 md:p-6">
          <span className="inline-block rounded-card bg-surface px-4 py-3 font-semibold">
            Tarama arka planda çalışıyor; sayfa kendiliğinden yenilenir. Bitene kadar bu dosya için sonuç yoktur.
          </span>
        </p>
      )}
      {confirmed.length > 0 && (
        <p className="panel bg-danger-soft p-5 font-semibold text-danger">
          Onaylanan:{" "}
          {confirmed
            .map((c) => `${c.caption}${c.topics.length ? ` (${[...new Set(c.topics.map(topicLabel))].join(", ")})` : ""}`)
            .join("; ")}
        </p>
      )}

      {selected && (
        <GerekceProvider key={selected.id}>
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[14.75rem_minmax(0,1fr)_18rem]">
            <aside aria-label="Adaylar" className="panel p-4 lg:col-span-2 xl:col-span-1">
              <h2 className="mb-2 px-1.5 font-semibold">
                {screening.summary.total} aday{" "}
                <span className="block text-sm font-normal text-muted">
                  {screening.summary.pending} bekliyor, {screening.summary.confirmed} onaylı, {screening.summary.dismissed} elendi
                </span>
              </h2>
              <CandidateList candidates={ordered} selected={selected.id} hrefFor={hrefFor} />
              {queue === null && (
                <div className="mt-4 px-1.5 max-xl:hidden">
                  <LoadFailed what="Sıradaki taramalar" />
                </div>
              )}
              {others.length > 0 && (
                <div className="mt-4 max-xl:hidden">
                  <h2 className="mb-1 px-1.5 font-semibold">Sıradaki taramalar</h2>
                  <ul>
                    {others.map((s) => (
                      <li key={s.id}>
                        <Link href={`/screenings/${s.id}`} className="row-link px-1.5 py-2">
                          <span className="block truncate text-sm font-semibold">{s.subject_name}</span>
                          <span className={`block text-xs ${s.status === "failed" ? "text-danger" : "text-muted"}`}>
                            {s.status === "failed" ? "Sonuç yok" : `${s.summary.pending} aday bekliyor`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>

            <Comparison
              entityUnread={entityId !== null && entity === null}
              candidate={selected}
              subject={subject}
              fields={fields}
              words={words}
              name={counts.name}
              canDecide={canDecide}
            />

            <aside className="panel space-y-4 p-4 lg:sticky lg:top-3" aria-label="Puan ve karar">
              <PuanHalkasi score={selected.score} thresholds={screening.thresholds} />
              <EsikBandi score={selected.score} thresholds={screening.thresholds} />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`chip ${DECISION_TONE[selected.decision]}`}>{DECISION_LABELS[selected.decision]}</span>
                <span className="chip chip-neutral">{BAND_LABELS[selected.band]}</span>
              </div>
              {selected.review_note !== null && (
                <p className="text-sm break-words">
                  <span className="font-semibold">Gerekçe:</span> {selected.review_note}
                  {selected.decided_automatically && " (eşik bandı tarafından otomatik)"}
                </p>
              )}
              {selected.reviewed_at !== null && (
                <p className="text-sm text-muted">Karar zamanı {formatDateTime(selected.reviewed_at)}</p>
              )}
              {selected.carried_from_id !== null && (
                <p className="text-sm text-muted">
                  Bu karar önceki taramada verildi ve aynı kişi ile aynı liste kaydı için buraya taşındı.
                </p>
              )}
              {canDecide ? (
                <MatchReview
                  screeningId={screening.id}
                  candidate={{ id: selected.id, decision: selected.decision, caption: selected.caption }}
                  nextHref={selected.decision === "pending" && nextPending ? hrefFor(nextPending) : null}
                />
              ) : (
                <p className="rounded-card bg-subtle p-3.5 text-sm text-muted">Kararı uyum görevlisi ya da sahip verir.</p>
              )}
              {ordered.length > 1 && (
                <AdayGezinme
                  prev={hrefFor(ordered[(index - 1 + ordered.length) % ordered.length])}
                  next={hrefFor(ordered[(index + 1) % ordered.length])}
                />
              )}
            </aside>
          </div>
        </GerekceProvider>
      )}

      {!selected && screening.status === "completed" && (
        <section className={`panel flex items-start gap-4 p-5 md:p-6 ${TONE_CLASSES[headline.tone] === "chip-success" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
          <Link2Off aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <p>
            <strong className="block font-semibold">{headline.text}</strong>
            Taranan öznelerin hiçbiri, eşiğin üstünde bir liste kaydına benzemedi. Sonuç yalnız aşağıdaki listeler ve sürümler için
            geçerlidir.
          </p>
        </section>
      )}

      <div className="deck">
        <section className="panel p-5 md:p-6 lg:col-span-7" aria-labelledby="ozne-baslik">
          <h2 id="ozne-baslik" className="section-title mb-2">
            Taranan özneler
          </h2>
          <ul className="rows">
            {screening.subjects.map((s) => (
              <li key={s.key} className="flex items-start justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <span className="block font-semibold break-words">{s.name}</span>
                  <span className="block text-sm break-words text-muted">
                    Aranan biçim: {s.normalized}
                    {s.stripped.length > 0 && ` (atılan ek: ${s.stripped.join(", ")})`}
                  </span>
                  {s.outcome === "failed" && (
                    <span className="block text-sm break-words text-danger">Taranamadı: {s.outcome_reason ?? "neden kaydedilmemiş"}</span>
                  )}
                  {s.outcome === "truncated" && (
                    <span className="block text-sm break-words text-warning">
                      Liste kesildi: {s.outcome_reason ?? "tamamı gösterilemedi"}
                    </span>
                  )}
                </div>
                <span className="chip chip-neutral shrink-0">{roleLabel(s.role, s.type === "person")}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel p-5 md:p-6 lg:col-span-5" aria-labelledby="kosu-baslik">
          <h2 id="kosu-baslik" className="section-title mb-2 flex items-center gap-2">
            <Link2 aria-hidden="true" className="size-4 text-muted" />
            Koşu bilgisi
          </h2>
          <dl className="rows text-sm">
            {[
              ["Veri kümesi", screening.dataset],
              ["Algoritma", screening.algorithm],
              ["Eşikler", formatThresholds(screening.thresholds)],
              ["Liste sürümleri", datasetVersions(screening.dataset_versions)],
            ].map(([label, value]) => (
              <div key={label} className="grid gap-x-4 py-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
