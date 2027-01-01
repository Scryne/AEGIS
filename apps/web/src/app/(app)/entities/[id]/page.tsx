// Varlık dosyası — kimlik, bağlar, belgeler, öneriler, tutarsızlıklar ve provenans.

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Baslik } from "@/components/baslik";
import { AutoRefresh } from "@/components/auto-refresh";
import { DiscrepancyReview } from "@/components/discrepancy-review";
import { DocumentUpload } from "@/components/document-upload";
import { DossierExport } from "@/components/dossier-export";
import { EntityIdentity } from "@/components/entity-edit";
import { EntityMerge } from "@/components/entity-merge";
import { RelationshipAdd, RelationshipRemove } from "@/components/relationship-editor";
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
import type { ScreeningList } from "@/lib/screening";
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
  const [sibList, adverseMedia, caseList, queue] = await Promise.all([
    canSib ? serverJson<{ items: SibOzet[] }>(`/sib-drafts?entity_id=${id}`) : Promise.resolve(null),
    serverJson<AdverseMediaList>(`/entities/${id}/adverse-media`),
    serverJson<{ items: CaseRow[] }>(`/cases?status=all&entity_id=${id}&limit=200`),
    serverJson<ScreeningList>(`/screenings?needs_action=true&entity_id=${id}&limit=1`),
  ]);
  const waiting = queue?.items[0];
  const sibDrafts = sibList?.items ?? [];
  const cases = caseList?.items ?? [];
  const extracting = (documents ?? []).some(
    (d) => d.extraction_status === "pending" || d.extraction_status === "running",
  );
  const openDiscrepancies = (discrepancies ?? []).filter((item) => item.status === "open");
  const closedDiscrepancies = (discrepancies ?? []).filter((item) => item.status !== "open");

  return (
    <div className="page">
      <AutoRefresh active={extracting} />
      <Baslik
        geri={{ href: "/entities", etiket: "Varlıklar" }}
        ust={[
          isCompany ? "Tüzel kişi" : "Gerçek kişi",
          countryName(entity.country),
          entity.tax_number && `vergi no ${entity.tax_number}`,
          entity.monitored ? "izlemede" : null,
        ]
          .filter(Boolean)
          .join(", ")}
        baslik={entity.name}
        dugmeler={
          <>
            {waiting && (
              <Link href={`/screenings/${waiting.id}`} className="btn-primary">
                {waiting.status === "failed" ? "Sonuç vermeyen taramayı aç" : "Bekleyen eşleşmeyi incele"}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            )}
            {canWrite && (
              <>
                <EntityActions entityId={entity.id} hasLei={entity.lei_code !== null} primary={!waiting} />
                <DossierExport entityId={entity.id} />
              </>
            )}
          </>
        }
        sag={
          score !== null && (
            <div className="md:text-right">
              <p className="display text-[4.5rem] leading-[0.9] md:text-[7rem]">{score.score}</p>
              <p className="mt-2 text-sm text-[#ffd9c4]">
                100 üzerinden risk, {score.band_label.toLocaleLowerCase("tr-TR")}.{!score.complete && " Tamamlanmadı."}
              </p>
            </div>
          )
        }
      />

      {entity.status === "merged" && entity.merged_into_id !== null && (
        <div className="panel bg-warning-soft p-5 text-warning">
          Bu kayıt başka bir kayda birleştirildi; burada işlem yapılamaz.{" "}
          <Link href={`/entities/${entity.merged_into_id}`} className="font-semibold underline">
            Güncel kaydı aç
          </Link>
        </div>
      )}

      {openDiscrepancies.length > 0 && (
        <a href="#tutarsizlik" className="panel block bg-danger-soft p-5 text-danger">
          <strong className="font-semibold">{openDiscrepancies.length} açık tutarsızlık.</strong> Beyan ile belge/kütük verisi
          çelişiyor; dosya kapatılmadan önce açıklanmalıdır.
        </a>
      )}
      {discrepancies === null && <LoadFailed what="Tutarsızlıklar" />}
      {queue === null && <LoadFailed what="Bekleyen eşleşmeler" />}

      <div className="deck">
        <div className="min-w-0 space-y-3 lg:col-span-7 xl:col-span-8">
          {/* Gerçek faydalanıcı (E2.1): sahiplik zincirinden hesap, graf ve gerekçe. */}
          {isCompany && <UboPanel entityId={entity.id} computation={ubo} failed={uboFailed} canWrite={canWrite} />}
          {(openDiscrepancies.length > 0 || closedDiscrepancies.length > 0) && (
            <section id="tutarsizlik" className="panel scroll-mt-4 p-5 md:p-6">
              <h2 className="mb-3 section-title">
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
          {proposalsFailed && <LoadFailed what="Bazı belgelerin önerileri" />}
          {pendingProposals.length > 0 && (
            <section className="panel p-5 md:p-6">
              <h2 className="mb-1 section-title">
                Onay bekleyen öneriler
              </h2>
              <p className="mb-3 text-sm text-muted">
                Belgeden çıkarılan bilgiler onaylanmadan kütüğe işlenmez.
              </p>
              <ul className="space-y-3">
                {pendingProposals.map((proposal) => (
                  <ProposalReview key={proposal.id} proposal={proposal} canWrite={canWrite} />
                ))}
              </ul>
            </section>
          )}
          {/* Bağlar: kayıtlı ilişkiler; faydalanıcı hesabı bunlardan yapılır. */}
          <section className="panel p-5 md:p-6" aria-labelledby="bag-baslik">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id="bag-baslik" className="section-title">
                Bağlı kişiler ve şirketler
              </h2>
              {canWrite && <RelationshipAdd entityId={entity.id} entityName={entity.name} isCompany={isCompany} />}
            </div>
            {relationships === null ? (
              <LoadFailed what="Bağlar" />
            ) : relationships.length === 0 ? (
              <p className="text-sm text-muted">Henüz bağ kaydedilmedi.</p>
            ) : (
              <ul className="rows">
                {relationships.map((relationship) => {
                  const other =
                    relationship.target_entity_id === entity.id
                      ? { id: relationship.source_entity_id, name: relationship.source_entity_name }
                      : { id: relationship.target_entity_id, name: relationship.target_entity_name };
                  return (
                    <li key={relationship.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <Link href={`/entities/${other.id}`} className="font-semibold break-words hover:underline">
                          {other.name ?? "(adsız kayıt)"}
                        </Link>
                        <div className="text-sm text-muted">
                          {REL_TYPE_LABELS[relationship.rel_type] ?? relationship.rel_type}
                          {relationship.role_title !== null && `, ${relationship.role_title}`}
                          {relationship.ownership_percent !== null &&
                            ` · %${relationship.ownership_percent.toLocaleString("tr-TR", { maximumFractionDigits: 4 })}`}
                          {relationship.end_date !== null && ` · ${formatDateOnly(relationship.end_date)} tarihinde bitti`}
                        </div>
                      </div>
                      <span className="chip chip-neutral shrink-0">
                        {SOURCE_LABELS[relationship.source_type] ?? relationship.source_type}
                      </span>
                      {canWrite && (
                        <RelationshipRemove entityId={entity.id} relationshipId={relationship.id} name={other.name ?? "Adsız kayıt"} />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="panel p-5 md:p-6">
            <h2 className="mb-3 section-title">Belgeler</h2>
            {documents === null ? (
              <LoadFailed what="Belgeler" />
            ) : documents.length === 0 ? (
              <p className="text-sm text-muted">Henüz belge yüklenmedi.</p>
            ) : (
              <ul className="mb-4 rows">
                {documents.map((document) => (
                  <li key={document.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold break-words">{document.filename}</div>
                      <div className="text-sm text-muted">
                        {DOC_TYPE_LABELS[document.doc_type] ?? document.doc_type} ·{" "}
                        {formatDateTime(document.created_at)}
                        {document.source_ref !== null && ` · ${document.source_ref}`}
                      </div>
                      {document.extraction_error !== null && (
                        <div className="text-sm text-warning">{document.extraction_error}</div>
                      )}
                      {document.extraction_warnings.map((warning) => (
                        <div key={warning} className="text-sm text-warning">
                          {warning}
                        </div>
                      ))}
                      {canWrite &&
                        (document.extraction_status === "failed" ||
                          document.extraction_status === "skipped") &&
                        document.doc_type !== "other" && <ExtractionRetry documentId={document.id} />}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="chip chip-neutral">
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
            {canWrite && (
                <div className="mt-4">
                  <DocumentUpload entityId={entity.id} />
                </div>
              )}
          </section>
          {/* Olumsuz haber (E2.5 beta): toplama + insan kararı; puana girmez. */}
          {adverseMedia !== null ? (
            <AdverseMediaPanel entityId={entity.id} data={adverseMedia} canWrite={canWrite} />
          ) : (
            <LoadFailed what="Olumsuz haberler" />
          )}
          <EntityIdentity entity={entity} canWrite={canWrite} />
          {/* Provenans: her değerin kim tarafından, ne zaman, nereden geldiği. */}
          <section className="panel p-5 md:p-6">
            <h2 className="mb-1 section-title">
              Veri kaynakları
            </h2>
            <p className="mb-3 text-sm text-muted">
              Her değerin kaynağı ve gözlem zamanı — rapordaki kanıt zinciri buradan gelir.
            </p>
            {attributes === null ? (
              <LoadFailed what="Veri kaynakları" />
            ) : attributes.length === 0 ? (
              <p className="text-sm text-muted">Kayıt yok.</p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Veri kaynakları çizelgesi" className="overflow-x-auto">
            <table className="data-table min-w-[34rem]">
                <thead>
                  <tr>
                    <th scope="col">Alan</th>
                    <th scope="col">Değer</th>
                    <th scope="col">Kaynak</th>
                    <th scope="col">Zaman</th>
                  </tr>
                </thead>
                <tbody>
                  {attributes.map((attribute) => (
                    <tr key={attribute.id}>
                      <td>{attributeLabel(attribute.name)}</td>
                      <td className="font-medium break-words">{attributeValue(attribute.name, attribute.value)}</td>
                      <td className="text-muted">
                        {SOURCE_LABELS[attribute.source_type] ?? attribute.source_type}
                        {!attribute.is_current && " (güncel değil)"}
                        {attribute.source_ref !== null && (
                          <span className="block break-words">{attribute.source_ref}</span>
                        )}
                      </td>
                      <td className="text-muted">{formatDateTime(attribute.observed_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-3 lg:col-span-5 xl:col-span-4">
          {/* Açıklanabilir risk puanı (E2.3): faktör dökümü ve zaman çizelgesi. */}
          {score !== null ? <RiskScorePanel score={score} canWrite={canWrite} /> : <LoadFailed what="Risk puanı" />}
          {/* Risk özeti: kurallar her yüklemede yeniden koşar, hiçbir şey saklanmaz. */}
          {risk !== null ? <RiskSummaryPanel risk={risk} /> : <LoadFailed what="Risk değerlendirmesi" />}
          {/* Vakalar (E3.2): bu varlık hakkında karar bekleyen ya da verilmiş konular. */}
          {(canWrite || cases.length > 0 || caseList === null) && (
            <section aria-labelledby="vaka-baslik" className="space-y-3 panel p-5 md:p-6">
              <h2 id="vaka-baslik" className="section-title">
                Vakalar
              </h2>
              {caseList === null ? (
                <LoadFailed what="Vakalar" />
              ) : cases.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {cases.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-2">
                      <span className={`chip ${SEVERITY_TONE[c.severity]}`}>
                        {c.severity_label}
                      </span>
                      <Link href={`/cases/${c.id}`} className="min-w-0 truncate text-fg underline">
                        {c.title}
                      </Link>
                      <span className={`chip ${STATUS_TONE[c.status]}`}>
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
          {canWrite && (
            <section className="panel p-5 md:p-6">
              <MonitoringToggle entityId={entity.id} monitored={entity.monitored} />
            </section>
          )}
          {canSib && (
            <section aria-labelledby="sib-baslik" className="space-y-3 panel p-5 md:p-6">
              <h2 id="sib-baslik" className="section-title">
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
                      <span className={`chip ${SIB_STATUS_TONE[t.status]}`}>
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
            <section className="panel p-5 md:p-6">
              <h2 className="mb-1 section-title">
                Üretilmiş raporlar
              </h2>
              <p className="mb-3 text-sm text-muted">
                Her rapor üretildiği andaki hâliyle donar; SHA-256 özeti, denetime sunulan
                dosyanın bu kayıtla aynı olduğunu gösterir.
              </p>
              <ul className="rows">
                {reports.map((report) => (
                  <li key={report.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {FORMAT_LABELS[report.report_format] ?? report.report_format} ·{" "}
                        {report.risk_level_label}
                      </div>
                      <div className="text-sm text-muted">
                        {formatDateTime(report.created_at)} · {formatBytes(report.size_bytes)}
                      </div>
                      <div className="truncate font-mono text-sm text-muted">
                        sha256:{report.sha256}
                      </div>
                    </div>
                    <FileDownload {...reportFile(report)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {canDecide && isActive && (
            <EntityMerge entityId={entity.id} entityName={entity.name} schemaType={entity.schema_type} />
          )}
        </div>
      </div>
    </div>
  );
}
