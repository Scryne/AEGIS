// Risk özeti paneli — kural tabanlı, gerekçeleriyle (E1.5).
//
// Panel bir PUAN göstermez, kuralların ürettiği CÜMLELERİ gösterir: "neden bu seviye"
// sorusunun cevabı ekranda okunabilir olmalıdır (ADR-0008). Seviyeyi yükseltmeyen ama
// karar bekleyen bulgular "işlem bekliyor" olarak ayrı işaretlenir — yüksek skorlu bir
// eşleşme, insan onaylamadan dosyayı Yüksek yapmaz.

import type { RiskSummary } from "@/lib/reports";
import { RISK_CLASSES } from "@/lib/reports";

export function RiskSummaryPanel({ risk }: { risk: RiskSummary }) {
  return (
    <section className="panel p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Risk değerlendirmesi</h2>
        <span className={`chip ${RISK_CLASSES[risk.level]}`}>{risk.level_label}</span>
      </div>
      <p className="mt-1 text-sm text-fg">{risk.rationale}</p>

      {!risk.complete && (
        <p className="mt-2 text-sm text-warning">
          Dosyada karar bekleyen bulgular var; değerlendirme tamamlanmamıştır.
        </p>
      )}

      {risk.findings.length > 0 ? (
        <ol className="mt-4 space-y-3">
          {risk.findings.map((finding) => (
            <li key={finding.code} className="border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{finding.title}</span>
                {finding.needs_action && (
                  <span className="chip chip-warning">
                    işlem bekliyor
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm break-words text-muted">{finding.rationale}</p>
              {finding.source_refs.length > 0 && (
                <p className="mt-1 text-sm text-muted">
                  Kaynak: {finding.source_refs.join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted">Kuralların ürettiği bulgu yok.</p>
      )}

      <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
        Bu özet bir karar desteği çıktısıdır; müşteri kabul, ret ya da şüpheli işlem
        bildirimi kararı yükümlü kuruma aittir.
      </p>
    </section>
  );
}
