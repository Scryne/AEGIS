"use client";

// Ziyaretçi örnek bir eşleşmede kararı kendisi verir; altta AEGIS'in yazacağı kayıt belirir.
// Doğru ya da yanlış denmez: ürün de demez. Bütün kayıtlar kurgusaldır, sunucuya istek gitmez.

import { Check, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";

import { AdHizasi, EsikBandi, PuanHalkasi } from "@/components/esleme-parcalari";
import { FIELD_STATE_LABELS, alignNames } from "@/lib/eslesme";
import type { FieldState } from "@/lib/eslesme";

interface Ornek {
  sekme: string;
  ours: string;
  theirs: string;
  score: number;
  alanlar: [label: string, ours: string, theirs: string | null, state: FieldState][];
}

const ESIKLER = { candidate_cutoff: 0.5, auto_dismiss_below: 0.65, auto_flag_at: 0.85 };

const ORNEKLER: Ornek[] = [
  {
    sekme: "Aynı ad, az bilgi",
    ours: "Mavi Deniz Turizm Ticaret Ltd. Şti.",
    theirs: "Mavi Deniz Turizm",
    score: 1,
    alanlar: [
      ["Ülke", "Türkiye", "Türkiye", "same"],
      ["Kuruluş", "12.04.2014", null, "unknown"],
      ["Adres", "Muğla", null, "unknown"],
      ["Vergi numarası", "0000012788", null, "unknown"],
    ],
  },
  {
    sekme: "Benzer ad, başka ülke",
    ours: "Poyraz Lojistik Hizmetleri A.Ş.",
    theirs: "Poyraz Logistik GmbH",
    score: 0.71,
    alanlar: [
      ["Ülke", "Türkiye", "Almanya", "different"],
      ["Kuruluş", "12.04.2011", "1998", "different"],
      ["Adres", "Mersin", "Bremen", "different"],
      ["Vergi numarası", "0000012416", null, "unknown"],
    ],
  },
  {
    sekme: "Farklı yazım, aynı numara",
    ours: "Yıldız İnşaat Sanayi A.Ş.",
    theirs: "YILDIZ INSAAT SAN. A.S.",
    score: 1,
    alanlar: [
      ["Ülke", "Türkiye", "Türkiye", "same"],
      ["Kuruluş", "03.09.2009", "2009", "similar"],
      ["Adres", "Ankara", "Ankara", "same"],
      ["Vergi numarası", "0000015009", "0000015009", "same"],
    ],
  },
];

const TON: Record<FieldState, string> = {
  same: "chip-success",
  similar: "chip-warning",
  different: "chip-danger",
  unknown: "chip-neutral",
};

type Karar = "ele" | "onayla";

function gerekce(o: Ornek, karar: Karar): string {
  const say = (s: FieldState) => o.alanlar.filter((a) => a[3] === s).map((a) => a[0].toLocaleLowerCase("tr-TR"));
  const farkli = say("different");
  const tutan = [...say("same"), ...say("similar")];
  const bilinmeyen = say("unknown");
  const parca = [
    karar === "ele" && farkli.length > 0 && `Farklı olan: ${farkli.join(", ")}.`,
    karar === "onayla" && tutan.length > 0 && `Tutan: ${tutan.join(", ")}.`,
    bilinmeyen.length > 0 && `Listede bulunmayan: ${bilinmeyen.join(", ")}.`,
  ].filter(Boolean);
  return parca.join(" ");
}

export function Deneme() {
  const [secili, setSecili] = useState(0);
  const [karar, setKarar] = useState<Karar | null>(null);
  const sekmeler = useRef<(HTMLButtonElement | null)[]>([]);
  const o = ORNEKLER[secili];
  const sec = (i: number) => {
    setSecili(i);
    setKarar(null);
  };
  const ok = (event: React.KeyboardEvent) => {
    const yon = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (yon === 0) return;
    event.preventDefault();
    const i = (secili + yon + ORNEKLER.length) % ORNEKLER.length;
    sec(i);
    sekmeler.current[i]?.focus();
  };

  return (
    <div className="panel p-4 md:p-7">
      <div role="tablist" aria-label="Örnek eşleşmeler" className="tabs max-sm:flex-wrap" onKeyDown={ok}>
        {ORNEKLER.map((x, i) => (
          <button
            key={x.sekme}
            ref={(el) => {
              sekmeler.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`ornek-${i}`}
            aria-selected={i === secili}
            aria-controls="ornek-panel"
            tabIndex={i === secili ? 0 : -1}
            onClick={() => sec(i)}
            className={`tab ${i === secili ? "bg-fg text-white hover:text-white" : ""}`}
          >
            {x.sekme}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="ornek-panel"
        aria-labelledby={`ornek-${secili}`}
        className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10"
      >
        <div className="min-w-0">
          <div className="grid grid-cols-2 gap-2 md:gap-3">
            <div className="rounded-card bg-subtle p-4 md:p-5">
              <p className="text-sm text-muted">Müşteriniz</p>
              <p className="section-title mt-1 break-words">{o.ours}</p>
            </div>
            <div className="rounded-card bg-night-raised p-4 text-white md:p-5">
              <p className="text-sm text-night-muted">Yaptırım listesindeki kayıt</p>
              <p className="section-title mt-1 break-words text-white">{o.theirs}</p>
            </div>
          </div>

          <table className="mt-4 w-full text-left text-sm md:text-[0.9375rem]">
            <caption className="sr-only">Alan alan karşılaştırma</caption>
            <thead className="sr-only">
              <tr>
                <th>Alan</th>
                <th>Müşteriniz</th>
                <th>Listede</th>
                <th>Sonuç</th>
              </tr>
            </thead>
            <tbody>
              {o.alanlar.map(([label, ours, theirs, state]) => (
                <tr key={label} className="border-t border-border first:border-t-0 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:py-2.5">
                  <th scope="row" className="py-3 pr-3 font-normal text-muted max-sm:order-1 max-sm:py-0">
                    {label}
                  </th>
                  <td className="py-3 pr-3 font-semibold max-sm:order-3 max-sm:py-1">{ours}</td>
                  <td className="py-3 pr-3 max-sm:order-4 max-sm:py-1">
                    {theirs === null ? (
                      <span className="inline-flex items-center gap-2 text-muted">
                        <i aria-hidden="true" className="unknown h-4 w-9 rounded-[0.3rem]" />
                        listede yok
                      </span>
                    ) : (
                      <span className="font-semibold">{theirs}</span>
                    )}
                  </td>
                  <td className="py-3 text-right max-sm:order-2 max-sm:py-0">
                    <span className={`chip ${TON[state]}`}>{FIELD_STATE_LABELS[state]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 border-t border-border pt-4">
            <p className="mb-2.5 text-sm text-muted">Adlar sözcük sözcük</p>
            <AdHizasi words={alignNames(o.ours, o.theirs)} ours={o.ours} theirs={o.theirs} />
          </div>
        </div>

        <div className="flex flex-col justify-center gap-4 rounded-card bg-subtle p-5">
          {karar === null ? (
            <>
              <PuanHalkasi score={o.score} thresholds={ESIKLER} />
              <EsikBandi score={o.score} thresholds={ESIKLER} />
              <p className="text-center font-semibold">Bu iki kayıt aynı şirket mi?</p>
              <div className="grid gap-2">
                <button type="button" className="btn-dark" onClick={() => setKarar("ele")}>
                  <X aria-hidden="true" className="size-4" />
                  Farklı, ele
                </button>
                <button type="button" className="btn-dark" onClick={() => setKarar("onayla")}>
                  <Check aria-hidden="true" className="size-4" />
                  Aynı, onayla
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="section-title">Kayıt böyle görünürdü</p>
              <dl className="rows text-sm">
                <div className="py-2.5">
                  <dt className="text-muted">Karar</dt>
                  <dd className="font-semibold">{karar === "ele" ? "Farklı kayıt, elendi" : "Aynı kayıt, onaylandı"}</dd>
                </div>
                <div className="py-2.5">
                  <dt className="text-muted">Gerekçeye eklenen bulgular</dt>
                  <dd className="font-semibold">{gerekce(o, karar)}</dd>
                </div>
                <div className="py-2.5">
                  <dt className="text-muted">Kararı veren</dt>
                  <dd className="font-semibold">Siz, uyum görevlisi olarak</dd>
                </div>
              </dl>
              <p className="text-sm text-muted">
                Bu bir örnek, hiçbir yere kaydedilmedi. Üründe karar, saatiyle birlikte denetim izine yazılır.
              </p>
              <button type="button" className="btn-quiet" onClick={() => sec((secili + 1) % ORNEKLER.length)}>
                <RotateCcw aria-hidden="true" className="size-4" />
                Başka örnek dene
              </button>
            </>
          )}
          <p className="sr-only" role="status">
            {karar === null ? "" : "Kararınızın örnek kaydı gösteriliyor."}
          </p>
        </div>
      </div>
    </div>
  );
}
