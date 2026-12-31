// Varlık dosyası — kimlik, bağlar, belgeler, öneriler, tutarsızlıklar ve provenans.

import Link from "next/link";
import { notFound } from "next/navigation";

import { AutoRefresh } from "@/components/auto-refresh";
import { DiscrepancyReview } from "@/components/discrepancy-review";
import { DocumentUpload } from "@/components/document-upload";
import { DossierExport } from "@/components/dossier-export";
import { EntityActions } from "@/components/entity-actions";
import { ExtractionRetry } from "@/components/extraction-retry";
import { MonitoringToggle } from "@/components/monitoring-toggle";
import { CaseCreate } from "@/components/case-controls";
import { SEVERITY_TONE, STATUS_TONE, type CaseRow } from "@/lib/cases";
import { AdverseMediaPanel, type AdverseMediaList } from "@/components/adverse-media-panel";
import { ProposalReview } from "@/components/proposal-review";
import { FileDownload } from "@/components/file-download";
import { LoadFailed, UnreadableRecord, unreadableMessage } from "@/components/notices";
import { RiskSummaryPanel } from "@/components/risk-summary";
import type { RiskScore } from "@/components/risk-score-panel";
import { RiskScorePanel } from "@/components/risk-score-panel";
import { SibCreate } from "@/components/sib-create";
import { UboPanel } from "@/components/ubo-panel";
import { SIB_STATUS_LABELS, SIB_STATUS_TONE, type SibOzet } from "@/lib/sib";
import { serverFetch, serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import type {
  AegisDocument,
  Discrepancy,
  Entity,
  EntityAttribute,
  ExtractionProposal,
  Relationship,
} from "@/lib/entities";
import {
  DOC_TYPE_LABELS,
  EXTRACTION_STATUS_LABELS,
  REL_TYPE_LABELS,
  SOURCE_LABELS,
  attributeLabel,
} from "@/lib/entities";
import type { Report, RiskSummary } from "@/lib/reports";
import type { UboComputation } from "@/lib/ubo";
import { FORMAT_LABELS, formatBytes, reportFile } from "@/lib/reports";
import { formatDateOnly, formatDateTime } from "@/lib/tarih";
import { countryName } from "@/lib/ulkeler";

export const metadata = { title: "Varlık dosyası" };

export const dynamic = "force-dynamic";

/** Gözlem değeri: tarih ve ülke alanları okunur yazılır, gerisi olduğu gibi. */
function attributeValue(name: string, value: string): string {
  if (name === "country") return countryName(value) ?? value;
  if (name === "incorporationDate" || name === "birthDate") return formatDateOnly(value) ?? value;
  return value;
}

export default async function EntityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();

  const res = await serverFetch(`/entities/${id}`);
  if (res.status === 404) notFound();
  if (!res.ok) {
    const unreadable = await unreadableMessage(res);
    if (unreadable === null) throw new Error("Varlık yüklenemedi.");
    return <UnreadableRecord message={unreadable} backHref="/entities" backLabel="Varlıklar" />;
  }
  const entity = (await res.json()) as Entity;

  const isCompany = entity.schema_type === "Company";
  const [attributes, relationships, documents, discrepancies, risk, reports, uboRes, score] =
    await Promise.all([
      serverJson<EntityAttribute[]>(`/entities/${id}/attributes`),
      serverJson<Relationship[]>(`/entities/${id}/relationships`),
      serverJson<AegisDocument[]>(`/documents?entity_id=${id}`),
      serverJson<Discrepancy[]>(`/entities/${id}/discrepancies`),
      serverJson<RiskSummary>(`/reports/risk/${id}`),
      serverJson<Report[]>(`/reports?entity_id=${id}`),
      isCompany ? serverFetch(`/entities/${id}/ubo`) : Promise.resolve(null),
      serverJson<RiskScore>(`/reports/score/${id}`),
    ]);

  // 404 "henüz hesap yapılmadı" demektir; diğer hatalar "okunamadı"dır.
  const ubo = uboRes?.ok ? ((await uboRes.json()) as UboComputation) : null;
  const uboFailed = uboRes !== null && !uboRes.ok && uboRes.status !== 404;

  // Öneriler belge başına gelir; hepsini tek listede topluyoruz.
  const proposalLists = await Promise.all(
    (documents ?? []).map((document) =>
      serverJson<ExtractionProposal[]>(`/documents/${document.id}/proposals`),
    ),
  );
  const proposals = proposalLists.flatMap((list) => list ?? []);
  const proposalsFailed = proposalLists.some((list) => list === null);
  const pendingProposals = proposals.filter((item) => item.status === "pending");

  // Birleştirilmiş kayıt yalnız okunur: işlem hedef kayıtta yapılır (sunucu da reddeder).
  const isActive = entity.status !== "merged";
  const canWrite = user.role !== "auditor" && isActive;
  const canDecide = user.role === "owner" || user.role === "compliance_officer";
  const canDecideDiscrepancy = canDecide && isActive;
  // ŞİB yüzeyi yalnız sahip/uyum görevlisine: diğer roller taslak olup olmadığını da göremez.
  const canSib = canDecide;
  const [sibList, adverseMedia, caseList] = await Promise.all([
    canSib ? serverJson<{ items: SibOzet[] }>(`/sib-drafts?entity_id=${id}`) : Promise.resolve(null),
    serverJson<AdverseMediaList>(`/entities/${id}/adverse-media`),
    serverJson<{ items: CaseRow[] }>(`/cases?status=all&entity_id=${id}&limit=200`),
  ]);
  const sibDrafts = sibList?.items ?? [];
  const cases = caseList?.items ?? [];
  const extracting = (documents ?? []).some(
    (d) => d.extraction_status === "pending" || d.extraction_status === "running",
  );
  const openDiscrepancies = (discrepancies ?? []).filter((item) => item.status === "open");
  const closedDiscrepancies = (discrepancies ?? []).filter((item) => item.status !== "open");

  return (
    <div className="page space-y-6">
      <AutoRefresh active={extracting} />
      <div>
        <Link href="/entities" className="back-link">
          ← Varlıklar
        </Link>
        <h1 className="page-title mt-1">{entity.name}</h1>
        <p className="text-sm text-muted">
          {entity.schema_type === "Person" ? "Gerçek kişi" : "Tüzel kişi"} ·{" "}
          <span className="font-mono">{entity.name_normalized}</span>
        </p>
      </div>

      {entity.status === "merged" && entity.merged_into_id !== null && (
        <div className="rounded-card border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
          Bu kayıt başka bir kayda birleştirildi; burada işlem yapılamaz.{" "}
          <Link href={`/entities/${entity.merged_into_id}`} className="underline">
            Güncel kaydı aç
          </Link>
        </div>
      )}

      {openDiscrepancies.length > 0 && (
        <div className="rounded-card border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
          <strong className="font-semibold">
            {openDiscrepancies.length} açık tutarsızlık.
          </strong>{" "}
          Beyan ile belge/kütük verisi çelişiyor; dosya kapatılmadan önce açıklanmalıdır.
        </div>
      )}
      {discrepancies === null && <LoadFailed what="Tutarsızlıklar" />}

      {/* Risk özeti — kurallar her yüklemede yeniden koşar, hiçbir şey saklanmaz. */}
      {risk !== null ? <RiskSummaryPanel risk={risk} /> : <LoadFailed what="Risk değerlendirmesi" />}

      {/* Açıklanabilir risk puanı (E2.3): faktör dökümü ve zaman çizelgesi. */}
      {score !== null ? <RiskScorePanel score={score} canWrite={canWrite} /> : <LoadFailed what="Risk puanı" />}

      {/* Gerçek faydalanıcı (E2.1): sahiplik zincirinden hesap, graf ve gerekçe. */}
      {isCompany && <UboPanel entityId={entity.id} computation={ubo} failed={uboFailed} canWrite={canWrite} />}

      {canWrite && (
        <section className="space-y-3 panel p-5">
          <EntityActions entityId={entity.id} hasLei={entity.lei_code !== null} />
          <div className="border-t border-border pt-3">
            <MonitoringToggle entityId={entity.id} monitored={entity.monitored} />
          </div>
          <div className="border-t border-border pt-3">
            <DossierExport entityId={entity.id} />
          </div>
        </section>
      )}

      {/* Vakalar (E3.2): bu varlık hakkında karar bekleyen ya da verilmiş konular. */}
      {(canWrite || cases.length > 0 || caseList === null) && (
        <section aria-labelledby="vaka-baslik" className="space-y-3 panel p-5">
          <h2 id="vaka-baslik" className="eyebrow">
            Vakalar
          </h2>
          {caseList === null ? (
            <LoadFailed what="Vakalar" />
          ) : cases.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {cases.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${SEVERITY_TONE[c.severity]}`}>
                    {c.severity_label}
                  </span>
                  <Link href={`/cases/${c.id}`} className="min-w-0 truncate text-fg underline">
                    {c.title}
                  </Link>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_TONE[c.status]}`}>
                    {c.status_label}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Bu varlık için açılmış vaka yok.</p>
          )}
          {canWrite && <CaseCreate entityId={entity.id} />}
        </section>
      )}

      {/* Olumsuz haber (E2.5 beta): toplama + insan kararı; puana girmez. */}
      {adverseMedia !== null ? (
        <AdverseMediaPanel entityId={entity.id} data={adverseMedia} canWrite={canWrite} />
      ) : (
        <LoadFailed what="Olumsuz haberler" />
      )}

      {canSib && (
        <section aria-labelledby="sib-baslik" className="space-y-3 panel p-5">
          <h2 id="sib-baslik" className="text-sm font-semibold text-fg">
            Şüpheli işlem bildirimi
          </h2>
          {sibList === null && <LoadFailed what="ŞİB taslakları" />}
          {sibDrafts.length > 0 && (
            <ul className="space-y-1 text-sm">
              {sibDrafts.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/sib/${t.id}`} className="font-mono underline">
                    {t.reference_no}
                  </Link>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${SIB_STATUS_TONE[t.status]}`}>
                    {SIB_STATUS_LABELS[t.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {isActive && <SibCreate entityId={entity.id} />}
        </section>
      )}

      {/* Üretilmiş raporlar: her biri saklama süresine tabi ve özetiyle kanıtlanabilir. */}
      {reports === null && <LoadFailed what="Üretilmiş raporlar" />}
      {reports !== null && reports.length > 0 && (
        <section className="panel p-5">
          <h2 className="mb-1 eyebrow">
            Üretilmiş raporlar
          </h2>
          <p className="mb-3 text-xs text-muted">
            Her rapor üretildiği andaki hâliyle donar; SHA-256 özeti, denetime sunulan
            dosyanın bu kayıtla aynı olduğunu gösterir.
          </p>
          <ul className="divide-y divide-border">
            {reports.map((report) => (
              <li key={report.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="text-sm text-fg">
                    {FORMAT_LABELS[report.report_format] ?? report.report_format} ·{" "}
                    {report.risk_level_label}
                  </div>
                  <div className="text-xs text-muted">
                    {formatDateTime(report.created_at)} · {formatBytes(report.size_bytes)}
                  </div>
                  <div className="truncate font-mono text-[10px] text-muted">
                    sha256:{report.sha256}
                  </div>
                </div>
                <FileDownload {...reportFile(report)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel p-5">
        <h2 className="mb-3 eyebrow">Kimlik</h2>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {[
            ["Vergi no", entity.tax_number],
            ["MERSİS no", entity.mersis_number],
            ["Ticaret sicil no", entity.trade_registry_number],
            ["LEI", entity.lei_code],
            ["T.C. kimlik no", entity.national_id_masked],
            ["Ülke", countryName(entity.country)],
            ["Kuruluş tarihi", formatDateOnly(entity.incorporation_date)],
            ["Doğum tarihi", formatDateOnly(entity.birth_date)],
            ["Adres", entity.address],
            ["Not", entity.notes],
          ]
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={String(label)}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-mono text-fg">{value}</dd>
              </div>
            ))}
        </dl>
      </section>

      {/* Bağlar — kayıtlı ilişkiler; UBO hesabı yukarıdaki panelde bunlardan yapılır. */}
      <section className="panel p-5">
        <h2 className="mb-3 eyebrow">
          Bağlı kişiler ve şirketler
        </h2>
        {relationships === null ? (
          <LoadFailed what="Bağlar" />
        ) : relationships.length === 0 ? (
          <p className="text-sm text-muted">Henüz bağ kaydedilmedi.</p>
        ) : (
          <ul className="divide-y divide-border">
            {relationships.map((relationship) => {
              const other =
                relationship.target_entity_id === entity.id
                  ? { id: relationship.source_entity_id, name: relationship.source_entity_name }
                  : { id: relationship.target_entity_id, name: relationship.target_entity_name };
              return (
                <li key={relationship.id} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <Link href={`/entities/${other.id}`} className="text-sm text-fg underline">
                      {other.name ?? "(adsız kayıt)"}
                    </Link>
                    <div className="text-xs text-muted">
                      {REL_TYPE_LABELS[relationship.rel_type] ?? relationship.rel_type}
                      {relationship.role_title !== null && ` — ${relationship.role_title}`}
                      {relationship.ownership_percent !== null &&
                        ` · %${relationship.ownership_percent.toLocaleString("tr-TR", { maximumFractionDigits: 4 })}`}
                      {relationship.end_date !== null && ` · ${formatDateOnly(relationship.end_date)} tarihinde bitti`}
                    </div>
                  </div>
                  <span className="shrink-0 rounded border border-border px-2 py-0.5 text-[10px] text-muted">
                    {SOURCE_LABELS[relationship.source_type] ?? relationship.source_type}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 eyebrow">Belgeler</h2>
        {documents === null ? (
          <LoadFailed what="Belgeler" />
        ) : documents.length === 0 ? (
          <p className="text-sm text-muted">Henüz belge yüklenmedi.</p>
        ) : (
          <ul className="mb-4 divide-y divide-border">
            {documents.map((document) => (
              <li key={document.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-sm text-fg">{document.filename}</div>
                  <div className="text-xs text-muted">
                    {DOC_TYPE_LABELS[document.doc_type] ?? document.doc_type} ·{" "}
                    {formatDateTime(document.created_at)}
                    {document.source_ref !== null && ` · ${document.source_ref}`}
                  </div>
                  {document.extraction_error !== null && (
                    <div className="text-xs text-warning">{document.extraction_error}</div>
                  )}
                  {document.extraction_warnings.map((warning) => (
                    <div key={warning} className="text-xs text-warning">
                      {warning}
                    </div>
                  ))}
                  {canWrite &&
                    (document.extraction_status === "failed" ||
                      document.extraction_status === "skipped") &&
                    document.doc_type !== "other" && <ExtractionRetry documentId={document.id} />}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded border border-border px-2 py-0.5 text-[10px] text-muted">
                    {EXTRACTION_STATUS_LABELS[document.extraction_status] ?? document.extraction_status}
                  </span>
                  <FileDownload
                    href={`/api/v1/documents/${document.id}/content`}
                    fallbackName={document.filename}
                    label={`${document.filename} indir`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {canWrite && <DocumentUpload entityId={entity.id} />}
      </section>

      {proposalsFailed && <LoadFailed what="Bazı belgelerin önerileri" />}
      {pendingProposals.length > 0 && (
        <section className="panel p-5">
          <h2 className="mb-1 eyebrow">
            Onay bekleyen öneriler
          </h2>
          <p className="mb-3 text-xs text-muted">
            Belgeden çıkarılan bilgiler onaylanmadan kütüğe işlenmez.
          </p>
          <ul className="space-y-3">
            {pendingProposals.map((proposal) => (
              <ProposalReview key={proposal.id} proposal={proposal} canWrite={canWrite} />
            ))}
          </ul>
        </section>
      )}

      {(openDiscrepancies.length > 0 || closedDiscrepancies.length > 0) && (
        <section className="panel p-5">
          <h2 className="mb-3 eyebrow">
            Tutarsızlıklar
          </h2>
          <ul className="space-y-3">
            {[...openDiscrepancies, ...closedDiscrepancies].map((discrepancy) => (
              <DiscrepancyReview
                key={discrepancy.id}
                discrepancy={discrepancy}
                canDecide={canDecideDiscrepancy}
              />
            ))}
          </ul>
        </section>
      )}

      {/* Provenans: her değerin kim tarafından, ne zaman, nereden geldiği. */}
      <section className="panel p-5">
        <h2 className="mb-1 eyebrow">
          Veri kaynakları
        </h2>
        <p className="mb-3 text-xs text-muted">
          Her değerin kaynağı ve gözlem zamanı — rapordaki kanıt zinciri buradan gelir.
        </p>
        {attributes === null ? (
          <LoadFailed what="Veri kaynakları" />
        ) : attributes.length === 0 ? (
          <p className="text-sm text-muted">Kayıt yok.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-muted">
                <th className="pb-2 font-medium">Alan</th>
                <th className="pb-2 font-medium">Değer</th>
                <th className="pb-2 font-medium">Kaynak</th>
                <th className="pb-2 font-medium">Zaman</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {attributes.map((attribute) => (
                <tr key={attribute.id}>
                  <td className="py-1.5 text-fg">{attributeLabel(attribute.name)}</td>
                  <td className="py-1.5 font-mono text-muted">{attributeValue(attribute.name, attribute.value)}</td>
                  <td className="py-1.5 text-muted">
                    {SOURCE_LABELS[attribute.source_type] ?? attribute.source_type}
                    {!attribute.is_current && " (güncel değil)"}
                    {attribute.source_ref !== null && (
                      <span className="block text-[10px]">{attribute.source_ref}</span>
                    )}
                  </td>
                  <td className="py-1.5 text-muted">{formatDateTime(attribute.observed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
