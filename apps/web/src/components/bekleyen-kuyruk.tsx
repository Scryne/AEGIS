"use client";

// Panelin ana bölümü: solda iş bekleyen taramalar, sağda üzerine gelinen ya da odaklanılanın
// önizlemesi. Satır her zaman taramayı açar; önizleme yalnız bakış içindir, karar orada verilmez.

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AdHizasi } from "@/components/esleme-parcalari";
import { FIELD_STATE_LABELS, type AlignedWord, type ComparedField, type FieldState } from "@/lib/eslesme";

export interface KuyrukSatiri {
  id: string;
  ad: string;
  baslik: string;
  sure: string;
  /** En yüksek bekleyen adayın puanı; aday yoksa ya da ayrıntı okunamadıysa `null`. */
  puan: string | null;
  sonucYok: boolean;
  acil: boolean;
  onizleme:
    | { tur: "aday"; kaynak: string; liste: string; kelimeler: AlignedWord[]; alanlar: ComparedField[]; digerAday: number }
    | { tur: "sonuc-yok"; neden: string }
    | { tur: "okunamadi" };
}

const DURUM: Record<FieldState, string> = {
  same: "chip-success",
  similar: "chip-success",
  different: "chip-danger",
  unknown: "chip-neutral",
};

export function BekleyenKuyruk({ satirlar, toplam, kararVerir }: { satirlar: KuyrukSatiri[]; toplam: number; kararVerir: boolean }) {
  const [secili, setSecili] = useState(satirlar[0].id);
  const aktif = satirlar.find((s) => s.id === secili) ?? satirlar[0];
  const o = aktif.onizleme;
  return (
    <div className="grid gap-3 lg:col-span-12 lg:grid-cols-12">
      <section className="panel p-5 md:p-6 lg:col-span-7" aria-labelledby="kuyruk-baslik">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="kuyruk-baslik" className="section-title">
            Sizi bekleyenler
          </h2>
          <Link href="/screenings?view=bekleyen" className="link text-sm">
            {toplam > satirlar.length ? `${toplam.toLocaleString("tr-TR")} taramanın tamamı` : "Kuyruğu aç"}
          </Link>
        </div>
        <ul className="grid gap-2">
          {satirlar.map((s) => (
            <li key={s.id}>
              <Link
                href={`/screenings/${s.id}`}
                onMouseEnter={() => setSecili(s.id)}
                onFocus={() => setSecili(s.id)}
                className={`grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-3.5 rounded-[1.125rem] border-[1.5px] p-3 sm:grid-cols-[4.25rem_minmax(0,1fr)_auto] ${
                  s.id === aktif.id ? "border-transparent bg-subtle lg:border-accent lg:bg-surface" : "border-transparent bg-subtle"
                }`}
              >
                {s.puan !== null ? (
                  <span className="display text-[1.875rem] leading-none">{s.puan}</span>
                ) : (
                  <span className={`grid h-11 place-items-center rounded-lg text-xs font-bold ${s.sonucYok ? "unknown" : "bg-border"}`}>
                    <span className={s.sonucYok ? "rounded bg-subtle px-1" : ""}>{s.sonucYok ? "yok" : "—"}</span>
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block font-semibold break-words text-fg">{s.ad}</span>
                  <span className="block text-sm text-muted">{s.baslik}</span>
                </span>
                <span className={`chip max-sm:col-start-2 max-sm:w-fit ${s.sonucYok || s.acil ? "chip-danger" : "chip-warning"}`}>{s.sure}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel flex flex-col p-5 max-lg:hidden md:p-6 lg:col-span-5" aria-label={`Önizleme: ${aktif.ad}`}>
        {o.tur === "aday" ? (
          <>
            <p className="text-sm text-muted">{o.kaynak}</p>
            <h3 className="section-title mt-0.5 break-words">{o.liste}</h3>
            <div className="my-5">
              <AdHizasi words={o.kelimeler} ours={aktif.ad} theirs={o.liste} />
            </div>
            <dl className="rows border-t border-border text-sm">
              {o.alanlar.map((a) => (
                <div key={a.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3 py-2">
                  <dt className="text-muted">{a.label}</dt>
                  <dd className="truncate font-semibold" title={a.ours ?? undefined}>
                    {a.ours ?? "Kayıtta yok"}
                  </dd>
                  <dd className={`chip ${DURUM[a.state]}`}>{FIELD_STATE_LABELS[a.state]}</dd>
                </div>
              ))}
            </dl>
            {o.digerAday > 0 && <p className="mt-3 text-sm text-muted">Bu taramada {o.digerAday} aday daha bekliyor.</p>}
          </>
        ) : o.tur === "sonuc-yok" ? (
          <>
            <h3 className="section-title break-words">{aktif.ad}</h3>
            <div className="unknown my-5 grid min-h-32 flex-1 place-items-center rounded-card p-6">
              <p className="max-w-[34ch] rounded-card bg-surface px-4 py-3 text-center font-semibold">
                Bu tarama sonuç vermedi. Temiz çıktığı anlamına gelmez.
              </p>
            </div>
            <p className="mb-4 text-sm break-words text-muted">{o.neden}</p>
          </>
        ) : (
          <>
            <h3 className="section-title break-words">{aktif.ad}</h3>
            <p role="alert" className="mt-3 text-sm text-danger">
              Aday ayrıntısı yüklenemedi; taramayı açıp oradan bakın.
            </p>
          </>
        )}
        <Link href={`/screenings/${aktif.id}`} className="btn-primary mt-auto w-full">
          {o.tur === "sonuc-yok" ? "Taramayı aç" : kararVerir ? "Karşılaştır ve karar ver" : "Karşılaştır"}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>
    </div>
  );
}
