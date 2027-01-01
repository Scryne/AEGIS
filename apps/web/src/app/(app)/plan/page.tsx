// Plan ve kullanım (E2.6, ADR-0012): bu ayın tarama sorguları ve izleme kapasitesi.
//
// Plan elle atanır; ekran yalnız gösterir. Aşım izni olmayan planda kota dolunca yeni tarama
// reddedilir, bu yüzden "kalan" sayısı ve durum en üstte, sade dille durur.

import { Baslik } from "@/components/baslik";
import { AdverseMediaBetaToggle } from "@/components/adverse-media-beta-toggle";
import { LoadFailed } from "@/components/notices";
import { serverFetch } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";

export const metadata = { title: "Plan ve Kullanım" };

export const dynamic = "force-dynamic";

interface Usage {
  plan: {
    code: string;
    name: string;
    included_queries: number;
    monitored_entity_limit: number;
    overage_allowed: boolean;
  };
  period_start: string;
  period_end: string;
  used_queries: number;
  remaining_queries: number;
  overage_queries: number;
  monitored_entities: number;
  blocked: boolean;
  warning: "ok" | "near" | "exhausted" | "overage";
  breakdown: {
    queries_total: number;
    queries_screen: number;
    queries_api: number;
    queries_batch: number;
    batch_rows: number;
  };
}

interface Statement {
  period_start: string;
  plan_code: string;
  included_queries: number;
  used_queries: number;
  overage_queries: number;
  monitored_entities: number;
  breakdown: Usage["breakdown"];
  closed_at: string;
}

const ay = (iso: string) =>
  new Date(iso).toLocaleDateString("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" });

const sayi = (n: number) => n.toLocaleString("tr-TR");
const gun = (iso: string) =>
  new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });

function Cubuk({ deger, sinir, label }: { deger: number; sinir: number; label: string }) {
  const oran = sinir > 0 ? Math.min(deger / sinir, 1) : 0;
  const ton = oran >= 1 ? "bg-danger" : oran >= 0.8 ? "bg-[#d98a1c]" : "bg-fg";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={sinir}
      aria-valuenow={Math.min(deger, sinir)}
      className="h-2.5 w-full overflow-hidden rounded-full bg-border"
    >
      <div className={`h-full ${ton}`} style={{ width: `${Math.round(oran * 100)}%` }} />
    </div>
  );
}

export default async function PlanPage() {
  const [user, res, betaRes] = await Promise.all([
    getCurrentUser(),
    serverFetch("/billing/usage"),
    serverFetch("/adverse-media/beta"),
  ]);
  const u = res.ok ? ((await res.json()) as Usage) : null;
  const beta = betaRes.ok ? ((await betaRes.json()) as { enabled: boolean }).enabled : null;
  const canStatements = user.role !== "analyst";
  const stRes = canStatements ? await serverFetch("/billing/statements") : null;
  const statements = stRes?.ok ? ((await stRes.json()) as Statement[]) : null;

  if (u === null) {
    return (
      <div className="page">
        <Baslik baslik="Plan ve kullanım" />
        <p role="alert" className="panel bg-danger-soft p-5 text-sm text-danger">
          Kullanım bilgisi yüklenemedi. Sayfayı yenileyin; sorun sürerse sistem yöneticinize
          haber verin.
        </p>
      </div>
    );
  }

  // Bitiş anı bir sonraki ayın ilk günü (hariç); kullanıcıya ayın son günü gösterilir.
  const sonGun = new Date(new Date(u.period_end).getTime() - 1).toISOString();
  const izlemeDolu = u.monitored_entities >= u.plan.monitored_entity_limit;

  return (
    <div className="page">
      <Baslik
        baslik="Plan ve kullanım"
        aciklama={`Kota taranan özne başına sayılır: bir şirket ve iki yöneticisi üç sorgudur. Gece izlemesinin kendi koşuları kotadan düşmez. Dönem ${gun(u.period_start)} – ${gun(sonGun)} (Türkiye saati).`}
      />

      {u.blocked && (
        <p role="alert" className="panel bg-danger-soft p-5 text-sm text-danger">
          Bu ayın sorgu hakkı doldu; yeni tarama başlatılamıyor. Planınızı yükseltmek için hesap
          yöneticinizle görüşün. Mevcut kayıtlar ve raporlar erişilebilir kalır.
        </p>
      )}

      {u.warning === "near" && (
        <p role="status" className="panel bg-warning-soft p-5 text-sm text-warning">
          Bu ayın sorgu hakkının %80&apos;i kullanıldı ({sayi(u.used_queries)} / {sayi(u.plan.included_queries)}).
          {u.plan.overage_allowed
            ? " Hak dolduktan sonra tarama sürer, aşım ayrıca faturalanır."
            : " Hak dolunca yeni tarama başlatılamaz; toplu işleri buna göre planlayın."}
        </p>
      )}

      {u.warning === "overage" && !u.blocked && (
        <p role="status" className="panel bg-warning-soft p-5 text-sm text-warning">
          Dahil sorgu hakkı doldu; tarama sürüyor. Bu ay {sayi(u.overage_queries)} sorgu ayrıca faturalanacak.
        </p>
      )}

      <section className="panel p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">{u.plan.name} planı</h2>
          <span className="chip chip-neutral">
            {u.plan.overage_allowed ? "Aşım ayrıca faturalanır" : "Kota dolunca tarama durur"}
          </span>
        </div>

        <div className="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold">Tarama sorgusu</span>
            <span className="display text-2xl">
              {sayi(u.used_queries)} <span className="text-base font-normal tracking-normal text-muted">/ {sayi(u.plan.included_queries)}</span>
            </span>
          </div>
          <Cubuk deger={u.used_queries} sinir={u.plan.included_queries} label="Tarama sorgusu kullanımı" />
          <p className="text-sm text-muted">
            {u.overage_queries > 0
              ? `Dahil kota ${sayi(u.overage_queries)} sorgu aşıldı.`
              : `Bu ay ${sayi(u.remaining_queries)} sorgu kaldı.`}
          </p>
          <dl className="grid grid-cols-3 gap-3 pt-2 text-sm">
            {(
              [
                ["Ekrandan", u.breakdown.queries_screen],
                ["API anahtarıyla", u.breakdown.queries_api],
                [`Toplu tarama (${sayi(u.breakdown.batch_rows)} satır)`, u.breakdown.queries_batch],
              ] as [string, number][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted">{k}</dt>
                <dd className="font-semibold">{sayi(v)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold">İzlenen varlık</span>
            <span className="display text-2xl">
              {sayi(u.monitored_entities)}{" "}
              <span className="text-base font-normal tracking-normal text-muted">/ {sayi(u.plan.monitored_entity_limit)}</span>
            </span>
          </div>
          <Cubuk
            deger={u.monitored_entities}
            sinir={u.plan.monitored_entity_limit}
            label="İzleme kapasitesi kullanımı"
          />
          <p className="text-sm text-muted">
            {izlemeDolu
              ? "İzleme kapasitesi dolu. Yeni varlık eklemek için önce birini izlemeden çıkarın."
              : "Varlıkları izlemeye varlık sayfasından alırsınız."}
          </p>
        </div>
        </div>
      </section>

      {canStatements && (
        <section aria-labelledby="donem-baslik" className="panel p-5 md:p-6">
          <h2 id="donem-baslik" className="section-title">
            Kapanmış dönemler
          </h2>
          <p className="mt-1 text-sm text-muted">
            Her ayın kullanımı ay bitince dondurulur ve sonradan değişmez. Tutar ve tahsilat sözleşmenizdedir.
          </p>
          {statements === null ? (
            <div className="mt-3">
              <LoadFailed what="Kapanmış dönemler" />
            </div>
          ) : statements.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Henüz kapanmış dönem yok.</p>
          ) : (
            <div tabIndex={0} role="region" aria-label="Kapanmış dönemler çizelgesi" className="mt-3 overflow-x-auto">
              <table className="data-table min-w-[30rem]">
                <thead>
                  <tr>
                    <th scope="col">Dönem</th>
                    <th scope="col">Plan</th>
                    <th scope="col" className="text-right">Sorgu</th>
                    <th scope="col" className="text-right">Aşım</th>
                    <th scope="col" className="text-right">İzlenen</th>
                  </tr>
                </thead>
                <tbody>
                  {statements.map((st) => (
                    <tr key={st.period_start}>
                      <td>{ay(st.period_start)}</td>
                      <td className="text-muted">{st.plan_code}</td>
                      <td className="text-right">
                        {sayi(st.used_queries)} / {sayi(st.included_queries)}
                      </td>
                      <td className={`py-1.5 text-right ${st.overage_queries > 0 ? "text-danger" : ""}`}>
                        {sayi(st.overage_queries)}
                      </td>
                      <td className="text-right">{sayi(st.monitored_entities)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {user.role === "owner" && (
        <section aria-label="Beta özellikler" className="panel p-5 md:p-6">
          {beta === null ? <LoadFailed what="Beta durumu" /> : <AdverseMediaBetaToggle enabled={beta} />}
        </section>
      )}
    </div>
  );
}
