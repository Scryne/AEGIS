import { ArrowDown, ArrowRight, Check, ChevronDown, FileText, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Doku } from "@/components/doku";
import { Wordmark } from "@/components/nav-links";
import { Deneme } from "@/components/tanitim/deneme";
import panelDar from "@/gorseller/panel-dar.webp";
import panel from "@/gorseller/panel.webp";

// Tanıtım sayfası. Ürün iddiası tek cümle: AEGIS kararı belgeler ve destekler, vermez.
// Buradaki her iddianın kodda karşılığı vardır (CLAUDE.md değişmezleri, rol matrisi, gece görevleri,
// ad normalleştirme); müşteri logosu, sayı ya da belge olmayan bir şey yazılmaz. Örnekler kurgusaldır.

export const metadata: Metadata = {
  title: { absolute: "AEGIS: müşteri şirketinizi tanıyın, kararınızı belgeleyin" },
  description:
    "MASAK yükümlüleri için kurum doğrulama, yaptırım ve PEP taraması, gerçek faydalanıcı hesabı, sürekli izleme ve denetime dayanan dosya.",
};

const BOLUMLER = [
  ["#deneyin", "Deneyin"],
  ["#urun", "Ürün"],
  ["#akis", "Nasıl çalışır"],
  ["#guvenlik", "Güvenlik"],
  ["#sorular", "Sorular"],
] as const;

const YAZIMLAR = [
  "Yıldız İnşaat Sanayi A.Ş.",
  "YILDIZ INSAAT SANAYI ANONIM SIRKETI",
  "Yildiz Insaat San. A.S.",
  "YILDIZ İNŞAAT SAN. AŞ",
];

const ADIMLAR = [
  [
    "Kimlik",
    "Unvan, vergi numarası, yöneticiler ve ortaklar tek kayıtta. Yüklediğiniz belgeden çıkan bilgiler öneri olarak gelir, siz onaylamadan kayda girmez.",
  ],
  ["Tarama", "Şirket ve bağlı kişiler uluslararası yaptırım ve PEP listelerinde, MASAK malvarlığı dondurma kararlarında aranır."],
  ["Karar", "Her aday puanı, eşleşme nedeni ve kaynağıyla gelir. Onaylamak ya da elemek sizin kararınızdır; eleme gerekçe ister."],
  ["Dosya", "Kimlik, sonuçlar, kararlar ve kaynaklar tek bir PDF ya da Word dosyasında toplanır, denetime hazır durur."],
] as const;

const GUVENCELER = [
  ["Tarama sizin sunucunuzda", "Arama motoru kendi ortamınızda çalışır. Müşteri kimlik bilgisi dış bir tarama servisine gönderilmez."],
  ["Kurumlar birbirini görmez", "Ayrım veritabanında, satır düzeyinde yapılır. Her uç iki ayrı kurumla sızıntı testinden geçer."],
  ["Değiştirilirse belli olur", "İşlemler birbirine zincirli bir denetim izine yazılır. Geçmiş bir kayıt değişirse zincir kırılır."],
  ["Kaynaksız bulgu yok", "Ekrandaki ve dosyadaki her bulgu, geldiği listeye, sürüme ya da belgeye bağlıdır."],
] as const;

const ROLLER = ["Hesap sahibi", "Uyum görevlisi", "Analist", "Denetçi"];
const YETKILER: [string, boolean[]][] = [
  ["Kayıt açma ve tarama", [true, true, true, false]],
  ["Eşleşmeyi onaylama ya da eleme", [true, true, false, false]],
  ["Vaka onaylama ve kapatma", [true, true, false, false]],
  ["Şüpheli işlem bildirimi taslağı", [true, true, false, false]],
  ["Denetim izini okuma", [true, true, false, true]],
  ["Ekip ve API anahtarı yönetimi", [true, false, false, false]],
];

const SORULAR = [
  [
    "AEGIS bir müşteriyi kabul ya da reddeder mi?",
    "Hayır. Eşleşmeyi, nedenini ve kaynağını gösterir; kararı yetkili kişi verir. AEGIS kararı gerekçesi ve saatiyle kaydeder.",
  ],
  [
    "Eşleşme çıkmaması şirketin temiz olduğu anlamına mı gelir?",
    "Hayır. Sonuç yalnız ekranda yazan listeler ve o listelerin sürümleri için geçerlidir. Tarama yarım kaldıysa ya da yapılamadıysa bu da açıkça yazar.",
  ],
  [
    "Hangi listelerde arama yapılıyor?",
    "OpenSanctions'ın derlediği uluslararası yaptırım ve PEP listeleri ile MASAK malvarlığı dondurma kararları. Her sonuç, kullanılan listeyi ve sürümünü taşır.",
  ],
  [
    "Müşteri bilgisi dışarı çıkar mı?",
    "Tarama için çıkmaz. Tek istisna kapalı gelen olumsuz haber aramasıdır: hesap sahibi açarsa aranan ad Google News'e gider ve bu, açma ekranında yazar.",
  ],
  [
    "Şüpheli işlem bildirimini MASAK'a gönderir mi?",
    "Hayır. Taslağı hazırlar ve eksikleri gösterir. Resmî bildirimi yükümlü, MASAK Online üzerinden kendisi yapar.",
  ],
  [
    "Kendi sistemimize bağlayabilir miyiz?",
    "Evet. API anahtarıyla tarama başlatılır, sonuç imzalı webhook ile bildirilir. Bildirimler kişisel veri taşımaz.",
  ],
  [
    "Nasıl hesap açılır?",
    "Herkese açık bir kayıt sayfası yoktur. Kurum hesabını kurulumun yöneticisi açar, ekip üyeleri davetle katılır.",
  ],
] as const;

const KAP = "mx-auto w-full max-w-[82rem] px-4 md:px-8";

function Baslik({ id, children, alt }: { id: string; children: ReactNode; alt?: ReactNode }) {
  return (
    <div className="max-w-3xl">
      <h2 id={id} className="display text-[clamp(1.875rem,3.6vw,3rem)] leading-[1.06] text-balance">
        {children}
      </h2>
      {alt && <p className="mt-4 max-w-2xl text-lg text-muted">{alt}</p>}
    </div>
  );
}

function Ozellik({ baslik, metin, children, className = "" }: { baslik: string; metin: string; children: ReactNode; className?: string }) {
  return (
    <article className={`panel flex flex-col justify-between gap-8 p-5 md:p-8 ${className}`}>
      <div className="max-w-lg">
        <h3 className="display text-2xl leading-tight">{baslik}</h3>
        <p className="mt-2.5 text-[1.0625rem] text-muted">{metin}</p>
      </div>
      {children}
    </article>
  );
}

/** Dolaylı pay hesabı: zincirdeki paylar çarpılır. */
function Ortaklik() {
  const satirlar = [
    ["Defne Varsayım", "%60 × %70", 42],
    ["Nehir Örnekli", "doğrudan", 30],
    ["Aras Denemeci", "%40 × %70", 28],
  ] as const;
  return (
    <div>
      <div aria-hidden="true" className="flex h-14 gap-1">
        {satirlar.map(([ad, , pay], i) => (
          <i key={ad} className={`rounded-[0.625rem] ${["bg-accent", "bg-fg", "bg-[#a69a8b]"][i]}`} style={{ width: `${pay}%` }} />
        ))}
      </div>
      <dl className="mt-4 grid gap-x-4 gap-y-3 sm:grid-cols-3">
        {satirlar.map(([ad, hesap, pay], i) => (
          <div key={ad} className="flex flex-col">
            <dt className="order-2 flex items-center gap-2 text-sm">
              <i aria-hidden="true" className={`size-2.5 rounded-full ${["bg-accent", "bg-fg", "bg-[#a69a8b]"][i]}`} />
              {ad}
            </dt>
            <dd className="order-1 display text-3xl">%{pay}</dd>
            <dd className="order-3 text-sm text-muted">{hesap}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Geceler() {
  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-14 items-end gap-1 md:gap-1.5">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} className={`rounded-full ${i === 11 ? "h-24 bg-accent" : "h-10 bg-white/20"}`} />
        ))}
      </div>
      <div className="mt-5 rounded-card bg-white/10 p-4">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          Uğur Makine A.Ş.
          <span className="chip chip-danger">Yeni eşleşme</span>
        </p>
        <p className="mt-1 text-sm text-night-muted">On ikinci gece listeye eklendi. Alarm ve vaka açıldı.</p>
      </div>
    </div>
  );
}

function Satirlar() {
  const satirlar = [
    ["2", "ABC Yapı Sanayi A.Ş.", "1 yaptırım adayı", "chip-danger"],
    ["3", "Temiz Lojistik A.Ş.", "Eşik üstü aday yok", "chip-success"],
    ["4", "Kapalı Motor Ltd. Şti.", "Sonuç yok", "unknown"],
    ["5", "(unvan boş)", "Geçersiz satır", "chip-neutral"],
  ] as const;
  return (
    <ul className="rows text-sm">
      {satirlar.map(([no, ad, sonuc, ton]) => (
        <li key={no} className="flex items-center gap-3 py-2.5">
          <span className="w-5 text-muted">{no}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{ad}</span>
          {ton === "unknown" ? (
            <span className="inline-flex items-center gap-2 font-semibold">
              <i aria-hidden="true" className="unknown h-4 w-7 rounded-[0.3rem]" />
              {sonuc}
            </span>
          ) : (
            <span className={`chip ${ton}`}>{sonuc}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Yazim() {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <ul className="space-y-1.5 text-sm">
        {YAZIMLAR.map((y) => (
          <li key={y} className="rounded-md bg-subtle px-3 py-2 font-semibold break-words">
            {y}
          </li>
        ))}
      </ul>
      <ArrowRight aria-hidden="true" className="size-6 text-accent max-sm:mx-auto max-sm:rotate-90" />
      <p className="rounded-card bg-fg px-5 py-4 text-center text-white">
        <span className="block text-sm text-night-muted">Aranan biçim</span>
        <span className="display text-xl">yildiz insaat</span>
      </p>
    </div>
  );
}

function Dosya() {
  return (
    <div className="rounded-card bg-surface p-5">
      <p className="flex items-center gap-2.5 font-semibold">
        <FileText aria-hidden="true" className="size-5 text-accent" />
        Poyraz Lojistik, inceleme dosyası
      </p>
      <ul className="mt-3 space-y-1.5 text-sm text-muted">
        {["Kimlik ve ortaklık yapısı", "Tarama sonuçları ve liste sürümleri", "Kararlar, gerekçeler, karar verenler", "Kaynak bağlantıları"].map((s) => (
          <li key={s} className="flex items-center gap-2">
            <Check aria-hidden="true" className="size-4 shrink-0 text-success" />
            {s}
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-border pt-3 text-sm text-muted">PDF ya da Word, SHA-256 özetiyle</p>
    </div>
  );
}

/** Taranan özneler: tamamı bitti, biri karar bekliyor ya da bir bölümü sonuç vermedi. */
function Kareler({ vurgu, yarim = false }: { vurgu: string; yarim?: boolean }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-8 gap-1.5 px-5 pt-5 md:px-7 md:pt-7">
      {Array.from({ length: 24 }, (_, i) => (
        <i key={i} className={`aspect-square rounded-[0.4rem] ${i === 12 || (yarim && i > 12) ? vurgu : "bg-success"}`} />
      ))}
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="tanitim">
      <a
        href="#icerik"
        className="sr-only z-50 rounded-full bg-fg px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        İçeriğe geç
      </a>

      <header className="sticky top-0 z-30 bg-bg">
        <div className={`${KAP} flex h-16 items-center justify-between gap-6`}>
          <Link href="/" aria-label="AEGIS, sayfanın başı">
            <Wordmark />
          </Link>
          <nav aria-label="Sayfa bölümleri" className="hidden items-center gap-1 lg:flex">
            {BOLUMLER.map(([href, ad]) => (
              <a key={href} href={href} className="rounded-full px-3.5 py-2 text-[0.9375rem] font-[560] text-muted transition-colors hover:text-fg">
                {ad}
              </a>
            ))}
          </nav>
          <Link href="/login" className="btn-dark">
            Giriş yap
          </Link>
        </div>
      </header>

      <main id="icerik" tabIndex={-1} className="outline-none">
        <section className="px-2 md:px-3" aria-labelledby="ana-baslik">
          <div className="panel relative isolate overflow-hidden bg-night text-white">
            <Doku yukseklik={0.2} />
            <div className="mx-auto w-full max-w-[82rem] px-4 pt-14 md:px-8 md:pt-24">
              <p className="font-semibold text-ember">MASAK yükümlüleri için kurum doğrulama</p>
              <h1
                id="ana-baslik"
                className="display mt-4 max-w-[17ch] text-[clamp(2.5rem,6.2vw,5.25rem)] leading-[0.98] text-balance"
              >
                <span className="block">Müşterinizi tanıyın.</span> <span className="block">Kararınızı belgeleyin.</span>
              </h1>
              <p className="mt-6 max-w-[38rem] text-lg text-night-muted md:text-xl">
                AEGIS şirketin kim olduğunu, arkasında kimlerin durduğunu ve yaptırım listelerinde geçip geçmediğini tek yerde
                gösterir. Kararı siz verirsiniz, AEGIS kanıtını saklar.
              </p>
              <div className="mt-8 flex flex-wrap gap-2.5">
                <Link href="/login" className="btn-primary min-h-12 px-6 text-base">
                  Çalışma alanına gir
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
                <a href="#deneyin" className="btn-glass min-h-12 px-6 text-base">
                  Örnek kararı deneyin
                  <ArrowDown aria-hidden="true" className="size-4" />
                </a>
              </div>
              <div className="yuksel mt-14 overflow-hidden rounded-t-[1.25rem] bg-bg ring-1 ring-white/15 max-sm:mx-auto max-sm:max-w-[22rem] md:mt-20">
                <picture>
                  <source media="(max-width: 639px)" srcSet={panelDar.src} width={panelDar.width} height={panelDar.height} />
                  <img
                    src={panel.src}
                    width={panel.width}
                    height={panel.height}
                    fetchPriority="high"
                    alt="AEGIS paneli: kararınızı bekleyen dört eşleşme, sıradaki eşleşmenin önizlemesi ve kayıtların durumu. Veriler kurgusaldır."
                    className="block h-auto w-full"
                  />
                </picture>
              </div>
            </div>
          </div>
        </section>

        <section id="deneyin" className={`${KAP} scroll-mt-20 pt-24 md:pt-36`} aria-labelledby="deneyin-baslik">
          <Baslik
            id="deneyin-baslik"
            alt="Aynı adı taşıyan iki şirket her zaman aynı şirket değildir. Aşağıdaki kurgusal örnekte kararı siz verin, kaydın nasıl oluştuğunu görün."
          >
            Bu iki kayıt aynı şirket mi?
          </Baslik>
          <div className="mt-8 md:mt-12">
            <Deneme />
          </div>
        </section>

        <section id="urun" className={`${KAP} scroll-mt-20 pt-24 md:pt-36`} aria-labelledby="urun-baslik">
          <Baslik id="urun-baslik" alt="Ortaklık yapısından gece taramasına, incelemenin her parçası aynı dosyada buluşur.">
            Bir şirketi tanımak için gereken her şey
          </Baslik>
          <div className="mt-8 grid gap-3 md:mt-12 lg:grid-cols-12">
            <Ozellik
              className="lg:col-span-7"
              baslik="Arkasında kimin durduğunu bulur"
              metin="Ortakların ortaklarına kadar iner, payları katman katman çarpar ve gerçek faydalanıcıyı hesabıyla birlikte gösterir."
            >
              <Ortaklik />
            </Ozellik>
            <article className="panel flex flex-col justify-between gap-8 bg-night p-5 text-white md:p-8 lg:col-span-5">
              <div>
                <h3 className="display text-2xl leading-tight">Her gece yeniden bakar</h3>
                <p className="mt-2.5 text-[1.0625rem] text-night-muted">
                  İzlemeye aldığınız kayıtlar her gece güncel listelerle taranır. Değişiklik olursa haberiniz olur.
                </p>
              </div>
              <Geceler />
            </article>
            <Ozellik
              className="lg:col-span-5"
              baslik="Dosyadan toplu tarar"
              metin="Müşteri listenizi yükleyin. Her satırın sonucu ayrı yazılır, sonuç vermeyen satır da gizlenmez."
            >
              <Satirlar />
            </Ozellik>
            <Ozellik
              className="lg:col-span-7"
              baslik="Türkçe yazımı bilir"
              metin="Büyük harf, noktasız yazım ya da kısaltılmış şirket türü aramayı şaşırtmaz. Bu dört yazım aynı kayda gider."
            >
              <Yazim />
            </Ozellik>
          </div>
        </section>

        <section className={`${KAP} pt-24 md:pt-36`} aria-labelledby="durust-baslik">
          <Baslik id="durust-baslik" alt="Tamamlanmamış bir tarama, olumlu bir sonuç gibi görünmemeli. Bu yüzden üç durumu ayrı gösteririz.">
            Sonuç yoksa “temiz” demeyiz
          </Baslik>
          <ul className="mt-8 grid gap-3 md:mt-12 md:grid-cols-3">
            <li className="panel">
              <Kareler vurgu="bg-success" />
              <div className="p-5 md:p-7">
                <h3 className="section-title text-success">Eşik üstü eşleşme bulunamadı</h3>
                <p className="mt-2 text-muted">Arama tamamlandı. Sonuç, yazan listeler ve sürümleri için geçerli.</p>
              </div>
            </li>
            <li className="panel">
              <Kareler vurgu="bg-[#e29a2e]" />
              <div className="p-5 md:p-7">
                <h3 className="section-title text-warning">Bir eşleşme karar bekliyor</h3>
                <p className="mt-2 text-muted">Aday bulundu. Yetkili biri karar verene kadar dosya tamamlanmış sayılmaz.</p>
              </div>
            </li>
            <li className="panel">
              <Kareler vurgu="unknown" yarim />
              <div className="p-5 md:p-7">
                <h3 className="section-title">Sonuç yok</h3>
                <p className="mt-2 text-muted">Tarama yapılamadı ya da yarım kaldı. Ekran bunu söyler ve yeniden taramayı önerir.</p>
              </div>
            </li>
          </ul>
        </section>

        <section id="akis" className={`${KAP} scroll-mt-20 pt-24 md:pt-36`} aria-labelledby="akis-baslik">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <Baslik id="akis-baslik">Kimlikten dosyaya dört adım</Baslik>
              <div className="mt-8 max-w-sm">
                <Dosya />
              </div>
            </div>
            <ol className="rows">
              {ADIMLAR.map(([ad, metin], i) => (
                <li key={ad} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 py-8 first:pt-0 md:grid-cols-[6rem_minmax(0,1fr)]">
                  <span aria-hidden="true" className="display text-5xl leading-none text-accent md:text-6xl">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="display text-2xl leading-tight">{ad}</h3>
                    <p className="mt-2 max-w-xl text-[1.0625rem] text-muted">{metin}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="guvenlik" className="scroll-mt-20 px-2 pt-24 md:px-3 md:pt-36" aria-labelledby="guvence-baslik">
          <div className="panel bg-night py-14 text-white md:py-24">
            <div className="mx-auto w-full max-w-[82rem] px-4 md:px-8">
              <h2 id="guvence-baslik" className="display max-w-3xl text-[clamp(1.875rem,3.6vw,3rem)] leading-[1.06] text-balance">
                Pazarlık konusu olmayanlar
              </h2>
              <dl className="mt-10 grid gap-x-16 md:mt-14 md:grid-cols-2">
                {GUVENCELER.map(([ad, metin]) => (
                  <div key={ad} className="border-t border-white/15 py-7">
                    <dt className="display text-xl">{ad}</dt>
                    <dd className="mt-2 max-w-prose text-[1.0625rem] text-night-muted">{metin}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-10 rounded-panel bg-night-raised p-5 md:p-8">
                <h3 className="display text-2xl">Herkes yalnız kendi işini görür</h3>
                <dl className="mt-4 md:hidden">
                  {YETKILER.map(([ad, var_]) => (
                    <div key={ad} className="border-t border-white/10 py-3.5">
                      <dt className="font-[560]">{ad}</dt>
                      <dd className="mt-0.5 text-sm text-night-muted">{ROLLER.filter((_, i) => var_[i]).join(", ")}</dd>
                    </div>
                  ))}
                </dl>
                <div className="relative mt-5 max-md:hidden">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-sm text-night-muted">
                        <th scope="col" className="pb-3 font-normal">
                          Yetki
                        </th>
                        {ROLLER.map((r) => (
                          <th key={r} scope="col" className="px-3 pb-3 text-center font-normal">
                            {r}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {YETKILER.map(([ad, var_]) => (
                        <tr key={ad} className="border-t border-white/10">
                          <th scope="row" className="py-3.5 pr-3 font-[560]">
                            {ad}
                          </th>
                          {var_.map((v, i) => (
                            <td key={ROLLER[i]} className="px-3 py-3.5">
                              {v ? (
                                <Check aria-hidden="true" className="mx-auto size-5 text-ember" />
                              ) : (
                                <Minus aria-hidden="true" className="mx-auto size-5 text-white/35" />
                              )}
                              <span className="sr-only">{v ? "Var" : "Yok"}</span>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="sorular" className={`${KAP} scroll-mt-20 pt-24 md:pt-36`} aria-labelledby="sorular-baslik">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-16">
            <Baslik id="sorular-baslik">Sık sorulanlar</Baslik>
            <div className="rows">
              {SORULAR.map(([soru, cevap]) => (
                <details key={soru} className="group">
                  <summary className="flex min-h-16 list-none items-center justify-between gap-6 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {soru}
                    <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" />
                  </summary>
                  <p className="max-w-2xl pb-6 text-[1.0625rem] text-muted">{cevap}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="px-2 pt-24 md:px-3 md:pt-36" aria-labelledby="son-baslik">
          <div className="panel relative isolate overflow-hidden bg-night text-white">
            <Doku />
            <div className="mx-auto flex w-full max-w-[82rem] flex-col gap-8 px-4 py-16 md:px-8 md:py-28">
              <h2 id="son-baslik" className="display max-w-[18ch] text-[clamp(2.25rem,5vw,4.25rem)] leading-none text-balance">
                “Neye göre karar verdiniz?” sorusuna hazır olun.
              </h2>
              <Link href="/login" className="btn-primary min-h-12 self-start px-6 text-base">
                Çalışma alanına gir
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${KAP} flex flex-col gap-6 py-10 text-sm text-muted md:flex-row md:items-start md:justify-between`}>
        <div className="max-w-md">
          <Wordmark />
          <p className="mt-3">
            AEGIS bir karar destek aracıdır. Müşteri kabulü ve şüpheli işlem bildirimi yükümlünün sorumluluğundadır.
          </p>
        </div>
        <nav aria-label="Alt bağlantılar" className="flex flex-wrap gap-x-6 gap-y-2">
          {BOLUMLER.map(([href, ad]) => (
            <a key={href} href={href} className="inline-flex min-h-8 items-center hover:text-fg hover:underline">
              {ad}
            </a>
          ))}
          <Link href="/login" className="inline-flex min-h-8 items-center font-semibold text-fg hover:underline">
            Giriş yap
          </Link>
        </nav>
      </footer>
    </div>
  );
}
