import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Doku } from "@/components/doku";
import { Wordmark } from "@/components/nav-links";

// Tanıtım sayfası. Ürün iddiası tek cümle: AEGIS kararı belgeler ve destekler, vermez.
// Akış numaralı adımlarla, güvenceler CLAUDE.md'deki değişmezlerle (Invariant 1-4) birebir.

const STEPS = [
  {
    title: "Kimlik",
    text: "Unvan, vergi numarası, yöneticiler ve gerçek faydalanıcılar tek kayıtta. İmza sirküleri ve faaliyet belgesinden çıkan bilgiler öneri olarak gelir, onayınız olmadan kütüğe girmez.",
  },
  {
    title: "Tarama",
    text: "Şirket ve bağlı kişiler uluslararası yaptırım/PEP listelerine ve MASAK malvarlığı dondurma kararlarına karşı taranır. Türkçe yazım farkları (A.Ş./Anonim Şirketi, İ/ı, sıra) normalize edilir.",
  },
  {
    title: "Karar",
    text: "Her aday skoru, eşleşme nedenleri ve kaynak bağlantısıyla gelir. Onaylamak ya da elemek sizin kararınızdır; eleme gerekçe ister ve gerekçe izde kalır.",
  },
  {
    title: "Dosya",
    text: "Kimlik, tarama sonuçları, kararlar ve kaynaklar tek bir PDF/Word dosyasında; SHA-256 özetiyle, denetimde sunulan dosyanın bu kayıtla aynı olduğu gösterilebilir.",
  },
];

const GUARANTEES = [
  ["Kiracı izolasyonu", "Veritabanı düzeyinde satır güvenliği (RLS); her uç iki kiracıyla sızıntı testinden geçer."],
  ["Değiştirilemez iz", "Her risk etkileyen eylem hash zincirli, yalnız eklenen bir denetim izine yazılır."],
  ["Kişisel veri içeride", "Tarama motoru kendi ortamınızda çalışır; kimlik bilgisi dış API'ye gönderilmez."],
  ["Kaynaksız bulgu yok", "Ekrandaki ve dosyadaki her bulgu, geldiği listeye ya da belgeye bağlıdır."],
];

const EXAMPLE = [
  ["Aday", "ABC Yapı · yaptırım"],
  ["Skor", "1,00"],
  ["Neden", "Ad yalnız hukuki ekte farklı"],
  ["Karar", "Analist onayı · gerekçe kayıtlı"],
];

export default function LandingPage() {
  return (
    <main className="space-y-3 p-3">
      <div className="panel relative isolate overflow-hidden bg-night p-5 text-white md:p-10">
        <Doku />
        <header className="flex items-center justify-between gap-3">
          <Wordmark inverse />
          <Link href="/login" className="btn-glass">
            Giriş yap
          </Link>
        </header>

        <section className="mt-14 grid items-end gap-10 md:mt-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>
            <p className="font-semibold text-ember">MASAK yükümlüleri için KYB</p>
            <h1 className="display mt-3 text-[clamp(2.25rem,5vw,4.25rem)] leading-[1.02] text-balance">
              Müşteri şirketinizi tanıyın, kararınızı kanıtıyla belgeleyin.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-night-muted">
              AEGIS kurum doğrulama, yaptırım ve PEP taraması ile denetime dayanıklı dosyayı tek çalışma alanında toplar.
              Uyum kararını belgeler ve destekler; kararı vermez.
            </p>
            <Link href="/login" className="btn-primary mt-8">
              Çalışma alanına gir
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>

          {/* Ürünün ana mesajı: sonuç önce, gerekçe sonra. Örnek veri kurgusaldır. */}
          <figure aria-label="Örnek tarama sonucu" className="rounded-card bg-surface p-5 text-sm text-fg md:p-6">
            <p className="text-muted">Örnek tarama · kurgusal veri</p>
            <p className="section-title mt-1">ABC Yapı Sanayi A.Ş.</p>
            <p className="mt-3">
              <span className="chip chip-danger">Onaylanmış eşleşme var</span>
            </p>
            <dl className="rows mt-4">
              {EXAMPLE.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <figcaption className="mt-3 text-muted">
              Tarama motora ulaşamazsa sonuç “temiz” değil, “sonuç YOK” olarak gösterilir.
            </figcaption>
          </figure>
        </section>
      </div>

      <section className="panel p-5 md:p-10" aria-labelledby="akis-baslik">
        <h2 id="akis-baslik" className="page-title">
          Kimlikten dosyaya dört adım
        </h2>
        <ol className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="display text-4xl text-accent" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="section-title mt-2">{step.title}</h3>
              <p className="mt-2 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel p-5 md:p-10" aria-labelledby="guvence-baslik">
        <h2 id="guvence-baslik" className="page-title">
          Pazarlık konusu olmayanlar
        </h2>
        <dl className="mt-8 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {GUARANTEES.map(([title, text]) => (
            <div key={title}>
              <dt className="section-title">{title}</dt>
              <dd className="mt-1.5 max-w-prose text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="px-5 py-5 text-sm text-muted md:px-10">
        AEGIS bir karar destek aracıdır; şüpheli işlem bildirimi ve müşteri kabulü yükümlünün sorumluluğundadır.
      </footer>
    </main>
  );
}
