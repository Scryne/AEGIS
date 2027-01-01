// Eşleşme kalitesi (E3.6): insan kararlarından yanlış pozitif ve inceleme oranı, işaretleme
// isabeti, eşik taraması ve önerisi, olumsuz haber isabeti, haftalık eğilim. Eşiği bu sayfa
// değiştirmez; öneri uyum görevlisinin kararıdır.

import { Baslik } from "@/components/baslik";
import Link from "next/link";

import { QualitySnapshotButton } from "@/components/quality-snapshot";
import { QualitySweep } from "@/components/quality-sweep";
import { serverFetch } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDay } from "@/lib/tarih";

export const metadata = { title: "Eşleşme Kalitesi" };

export const dynamic = "force-dynamic";

interface Matching {
  total: number;
  auto_dismissed: number;
  pending: number;
  confirmed: number;
  dismissed: number;
  false_positive_rate: number | null;
  review_rate: number | null;
  flag_precision: number | null;
  flag_recall: number | null;
  min_confirmed_score: number | null;
  sweep: { threshold: number; saved_reviews: number; lost_confirmed: number; current: boolean }[];
  recommendation: { status: "insufficient" | "keep" | "raise"; message: string; threshold?: number } | null;
}

interface Quality {
  thresholds: { auto_dismiss_below: number; auto_flag_at: number };
  matching: Matching;
  adverse_media: {
    candidates: number;
    reviewed: number;
    relevant: number;
    precision: number | null;
    hint_precision: number | null;
    promotion_ready: boolean;
  };
  history: {
    id: string;
    created_at: string;
    reason: string;
    label_count: number;
    thresholds: { auto_dismiss_below: number };
    metrics: { false_positive_rate: number | null; review_rate: number | null };
  }[];
}

const pct = (v: number | null | undefined) => (v == null ? "—" : `%${(v * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`);
const esik = (v: number) => v.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const REASON: Record<string, string> = { manual: "Elle", weekly: "Haftalık" };

export default async function QualityPage() {
  const user = await getCurrentUser();
  if (user.role === "analyst") {
    return (
      <div className="page">
        <Baslik baslik="Eşleşme kalitesi" aciklama="Bu sayfa sahip, uyum görevlisi ve denetçiye açıktır." />
      </div>
    );
  }
  const res = await serverFetch("/quality/matching");
  if (!res.ok) throw new Error("Kalite ölçümü yüklenemedi.");
  const q = (await res.json()) as Quality;
  const m = q.matching;
  const canWrite = user.role === "owner" || user.role === "compliance_officer";
  const rec = m.recommendation;

  const tiles: [string, string, string][] = [
    ["Yanlış pozitif oranı", pct(m.false_positive_rate), "İnsanın elediği / karar verdiği"],
    ["İnceleme oranı", pct(m.review_rate), "İnsan kararı gereken aday payı"],
    ["İşaret isabeti", pct(m.flag_precision), `Skor ≥ ${esik(q.thresholds.auto_flag_at)} olup onaylanan`],
    ["İşaret duyarlılığı", pct(m.flag_recall), "Onaylananların işaretlenmiş payı"],
  ];

  return (
    <div className="page">
      <Baslik
        baslik="Eşleşme kalitesi"
        aciklama="Ölçüm, ekibinizin eşleşme kararlarından çıkar: onaylanan gerçek eşleşme, elenen yanlış pozitiftir. Motorun kendiliğinden elediği adayların doğrusu bilinmez, ölçüme girmez. Her yeni karar bir sonraki ölçümü besler."
        eylem={canWrite && <QualitySnapshotButton />}
        sayilar={tiles.map(([etiket, deger, aciklama]) => ({
          deger,
          etiket: (
            <>
              <span className="block font-semibold text-white">{etiket}</span>
              {aciklama}
            </>
          ),
        }))}
      />
      <p className="px-5 text-sm text-muted md:px-6">
        Etiket: <span className="font-mono">{m.confirmed}</span> onaylı, <span className="font-mono">{m.dismissed}</span>{" "}
        elenen · bekleyen <span className="font-mono">{m.pending}</span> · motorun elediği{" "}
        <span className="font-mono">{m.auto_dismissed}</span> · toplam aday <span className="font-mono">{m.total}</span>
      </p>

      <section aria-labelledby="esik-baslik" className="space-y-4 panel p-5 md:p-6">
        <div>
          <h2 id="esik-baslik" className="section-title">
            Otomatik eleme eşiği
          </h2>
          <p className="mt-1 text-sm text-muted">
            Mevcut: <span className="font-mono">{esik(q.thresholds.auto_dismiss_below)}</span>. Eşik yükseldikçe daha az
            inceleme gerekir; onaylı bir eşleşmenin altında kalması kabul edilemez.
          </p>
        </div>
        {rec && (
          <p
            role="status"
            className={`rounded-card p-4 text-sm ${rec.status === "raise" ? "bg-warning-soft text-warning" : "bg-subtle"}`}
          >
            {rec.message}
            {rec.status === "raise" && canWrite && (
              <>
                {" "}Eşiği{" "}
                <Link href="/settings" className="link">
                  Ayarlar
                </Link>
                &apos;dan siz değiştirirsiniz; değişiklik gerekçesiyle denetim izine yazılır.
              </>
            )}
          </p>
        )}
        <QualitySweep rows={m.sweep} />
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section aria-labelledby="trend-baslik" className="space-y-3 panel p-5 md:p-6">
          <h2 id="trend-baslik" className="section-title">
            Eğilim
          </h2>
          {q.history.length === 0 ? (
            <p className="text-sm text-muted">Henüz kayıtlı ölçüm yok. Haftalık ölçüm Pazartesi sabahı alınır.</p>
          ) : (
            <div tabIndex={0} role="region" aria-label="Eğilim çizelgesi" className="overflow-x-auto">
            <table className="data-table min-w-[26rem]">
              <thead>
                <tr>
                  <th scope="col">Tarih</th>
                  <th scope="col" className="text-right">Etiket</th>
                  <th scope="col" className="text-right">Yanlış pozitif</th>
                  <th scope="col" className="text-right">İnceleme</th>
                  <th scope="col" className="text-right">Eşik</th>
                </tr>
              </thead>
              <tbody>
                {q.history.map((h) => (
                  <tr key={h.id}>
                    <td className="text-muted">
                      {formatDay(h.created_at)} · {REASON[h.reason] ?? h.reason}
                    </td>
                    <td className="text-right">{h.label_count}</td>
                    <td className="text-right">{pct(h.metrics.false_positive_rate)}</td>
                    <td className="text-right">{pct(h.metrics.review_rate)}</td>
                    <td className="text-right">{esik(h.thresholds.auto_dismiss_below)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </section>

        <section aria-labelledby="haber-baslik" className="space-y-3 panel p-5 md:p-6">
          <h2 id="haber-baslik" className="section-title">
            Olumsuz haber (beta) isabeti
          </h2>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-sm text-muted">İncelenen</dt>
              <dd className="display text-2xl">
                {q.adverse_media.reviewed}/{q.adverse_media.candidates}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">İlgili payı</dt>
              <dd className="display text-2xl">{pct(q.adverse_media.precision)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Olumsuz terimli</dt>
              <dd className="display text-2xl">{pct(q.adverse_media.hint_precision)}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted">
            Puana alınma ön koşulu: en az 100 incelenmiş haber ve %80 ilgili payı.{" "}
            {q.adverse_media.promotion_ready
              ? "Koşul sağlandı; karar sizin."
              : "Henüz sağlanmadı; haberler puana girmez."}
          </p>
        </section>
      </div>
    </div>
  );
}
