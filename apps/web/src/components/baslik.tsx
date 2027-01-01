// Sayfa başlığı: nerede olduğunuz, sayfanın tek cümlesi, asıl eylem ve (varsa) sayılar.
// Sayılar bağlantıysa ilgili listeye götürür. Okunamayan sayı "—" ile, nedeniyle yazılır.

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Doku } from "@/components/doku";

export interface Sayi {
  deger: ReactNode;
  etiket: ReactNode;
  href?: string;
}

const SUTUN: Record<number, string> = {
  1: "",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

export function Baslik({
  geri,
  ust,
  baslik,
  aciklama,
  dugmeler,
  eylem,
  sag,
  sayilar,
  buyuk = false,
  kir = false,
}: {
  geri?: { href: string; etiket: string };
  ust?: ReactNode;
  baslik: ReactNode;
  aciklama?: ReactNode;
  /** Başlığın altında duran eylem satırı. */
  dugmeler?: ReactNode;
  eylem?: ReactNode;
  sag?: ReactNode;
  sayilar?: Sayi[];
  buyuk?: boolean;
  /** Başlık dosya adı gibi kırılmayan bir metinse her yerden kırılabilir. */
  kir?: boolean;
}) {
  return (
    <header className="relative isolate overflow-hidden rounded-panel bg-night text-white">
      <Doku />
      <div className="flex flex-col gap-5 px-5 py-6 md:flex-row md:items-end md:justify-between md:gap-8 md:px-7">
        <div className="min-w-0">
          {geri && (
            <Link href={geri.href} className="back-link -mt-1 mb-1 text-night-muted">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {geri.etiket}
            </Link>
          )}
          {ust && <p className="mb-1.5 text-sm text-night-muted">{ust}</p>}
          <h1
            className={`display leading-[1.06] ${buyuk ? "max-w-[22ch] text-[2rem] md:text-[2.75rem]" : "max-w-[32ch] text-[1.75rem] md:text-[2.125rem]"} ${kir ? "[overflow-wrap:anywhere]" : "break-words"}`}
          >
            {baslik}
          </h1>
          {aciklama && <div className="mt-2.5 max-w-[68ch] text-sm text-night-muted">{aciklama}</div>}
          {dugmeler && <div className="mt-5 flex flex-wrap items-start gap-2">{dugmeler}</div>}
        </div>
        {(eylem || sag) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
            {sag}
            {eylem}
          </div>
        )}
      </div>
      {sayilar && sayilar.length > 0 && (
        <dl className={`grid grid-cols-2 gap-px border-t border-white/15 bg-white/15 ${SUTUN[sayilar.length] ?? "lg:grid-cols-4"}`}>
          {sayilar.map((s, i) => {
            const ic = (
              <>
                <dd className="display order-first text-[1.75rem] leading-tight md:text-[2.125rem]">{s.deger}</dd>
                <dt className="text-sm text-night-muted">{s.etiket}</dt>
              </>
            );
            const sinif = `relative flex flex-col bg-night/85 px-5 py-3.5 md:px-7 ${i === sayilar.length - 1 && sayilar.length % 2 === 1 ? "max-lg:col-span-2" : ""}`;
            return s.href ? (
              <div key={i} className={`${sinif} transition-colors hover:bg-night/50`}>
                {ic}
                <Link href={s.href} className="absolute inset-0 -outline-offset-4">
                  <span className="sr-only">
                    {s.etiket}: {s.deger}, aç
                  </span>
                </Link>
              </div>
            ) : (
              <div key={i} className={sinif}>
                {ic}
              </div>
            );
          })}
        </dl>
      )}
    </header>
  );
}
