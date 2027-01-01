// Oturumsuz sayfaların (giriş, parola) ortak düzeni: solda ürünün sözü, sağda form.

import type { ReactNode } from "react";

import { Doku } from "@/components/doku";
import { Wordmark } from "@/components/nav-links";

export function KapiDuzeni({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] gap-3 p-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:grid-rows-1">
      <section className="panel relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-night p-5 text-white md:p-10">
        <Doku />
        <Wordmark inverse />
        <div className="hidden md:block">
          <p className="display max-w-lg text-4xl text-balance">Kararı siz verirsiniz. AEGIS her kararı kanıtıyla belgeler.</p>
          <ul className="mt-6 max-w-md space-y-2.5 text-night-muted">
            <li>Sonuç vermeyen tarama hiçbir zaman temiz görünmez.</li>
            <li>Her eşleşme skoru, nedeni ve kaynağıyla gelir.</li>
            <li>Her eylem değiştirilemez denetim izine yazılır.</li>
          </ul>
        </div>
        <p className="hidden text-sm text-night-muted md:block">
          MASAK yükümlüleri için kurum doğrulama ve tarama çalışma alanı.
        </p>
      </section>
      <section className="panel flex items-center justify-center p-5 md:p-10">
        <div className="w-full max-w-sm">
          <h1 className="page-title mb-2">{baslik}</h1>
          {children}
        </div>
      </section>
    </main>
  );
}
