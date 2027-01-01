"use client";

// Açıklanabilir risk puanı (E2.3). Puan tek başına bir sayı değil, faktör tablosudur:
// her satır ne kadar puan kattığını, gerekçesini ve dayandığı kaydı gösterir. Seviye (ADR-0008)
// "neden bu kademe", puan "ne kadar ve hangi faktörlerden" sorusunu cevaplar.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { formatTimestamp } from "@/lib/tarih";

export interface ScoreFactor {
  code: string;
  label: string;
  points: number;
  occurrences: number;
  reason: string;
  evidence: string[];
}

export interface ScoreHistoryItem {
  id: string;
  score: number;
  band: string;
  band_label: string;
  reason: string;
  weights_version: string;
  created_at: string;
}

export interface RiskScore {
  entity_id: string;
  score: number;
  band: "low" | "medium" | "high";
  band_label: string;
  complete: boolean;
  weights_version: string;
  notes: string[];
  factors: ScoreFactor[];
  recorded: boolean;
  history: ScoreHistoryItem[];
}

const BAND_TONE: Record<RiskScore["band"], string> = { low: "bg-success", medium: "bg-[#d98a1c]", high: "bg-danger" };

const REASON_LABELS: Record<string, string> = {
  manual: "elle kayda geçirildi",
  ubo_compute: "UBO hesabından sonra",
  monitoring_alert: "izleme alarmıyla otomatik",
  case_decision: "vaka kararıyla",
};

function Evidence({ refValue }: { refValue: string }) {
  if (/^https?:\/\//.test(refValue)) {
    return (
      <a href={refValue} target="_blank" rel="noreferrer" className="link">
        kaynak
      </a>
    );
  }
  const [kind, id] = refValue.split(":", 2);
  if (kind === "ubo") return <a href="#ubo-baslik" className="link">UBO hesabı</a>;
  if (kind === "entity" && id) return <a href={`/entities/${id}`} className="link">varlık kaydı</a>;
  if (kind === "screening" && id) return <a href={`/screenings/${id}`} className="link">tarama</a>;
  return <span className="font-mono">{refValue}</span>;
}

export function RiskScorePanel({ score, canWrite }: { score: RiskScore; canWrite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Çubuklar puanın kendi ölçeğinde (100): en büyük kaleme göre ölçeklenince tek kalemli +10/100 "Düşük" bir döküm
  // tam dolu çubukla çiziliyordu (2026-11-25). Kalemler 100'ü aşarsa toplam esas alınır, oranlar korunur.
  const max = Math.max(100, score.factors.reduce((sum, f) => sum + f.points, 0));

  async function record() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reports/score/${score.entity_id}/snapshot`, { method: "POST" });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(payload?.error?.message ?? "Puan kayda geçirilemedi.");
        return;
      }
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 panel p-5 md:p-6" aria-labelledby="puan-baslik">
      <div>
        <h2 id="puan-baslik" className="section-title">
          {score.score > 0 ? `${score.score} puan nereden geldi?` : "Risk puanı 0"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          100 üzerinden, {score.band_label.toLocaleLowerCase("tr-TR")}. Yalnız dosyadaki bulgulardan hesaplanır (ağırlıklar{" "}
          {score.weights_version}).
        </p>
      </div>

      {!score.complete && (
        <p className="text-sm text-warning">
          Dosyada karar bekleyen bulgular var; puan tamamlanmış değerlendirme sayılmaz.
        </p>
      )}
      {score.notes.map((note) => (
        <p key={note} className="text-sm text-danger">
          {note}
        </p>
      ))}

      {score.factors.length === 0 ? (
        <p className="text-sm text-muted">Puanı yükselten bir faktör yok.</p>
      ) : (
        <ul className="rows">
          {score.factors.map((factor) => (
            <li key={factor.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {factor.label}
                  {factor.occurrences > 1 && <span className="font-normal text-muted"> ×{factor.occurrences}</span>}
                </p>
                <p className="text-sm break-words text-muted">{factor.reason}</p>
                {factor.evidence.length > 0 && (
                  <p className="flex flex-wrap gap-x-2 text-sm text-muted">
                    Dayanak:
                    {factor.evidence.slice(0, 4).map((ref) => (
                      <Evidence key={ref} refValue={ref} />
                    ))}
                  </p>
                )}
              </div>
              <span className="display text-2xl leading-none">+{factor.points}</span>
              <div className="col-span-2 mt-2 h-1.5 rounded-full bg-border" aria-hidden="true">
                <div className={`h-1.5 rounded-full ${BAND_TONE[score.band]}`} style={{ width: `${(factor.points / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div className="text-sm text-muted">
          {score.recorded
            ? "Bu döküm kayda geçmiş durumda."
            : "Canlı döküm son kayıttan farklı (ya da hiç kaydedilmedi)."}
        </div>
        {canWrite && !score.recorded && (
          <button
            type="button"
            onClick={record}
            disabled={busy}
            className="btn-quiet btn-small"
          >
            {busy ? "Kaydediliyor…" : "Puanı kayda geçir"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {score.history.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">Zaman çizelgesi</h3>
          <ol className="space-y-1">
            {score.history.map((item) => (
              <li key={item.id} className="grid grid-cols-[2rem_4rem_1fr] items-baseline gap-x-2 text-sm">
                <span className="text-right font-mono tabular-nums text-fg">{item.score}</span>
                <span className="text-fg">{item.band_label}</span>
                <span className="text-muted">
                  {formatTimestamp(item.created_at)} · {REASON_LABELS[item.reason] ?? item.reason}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
