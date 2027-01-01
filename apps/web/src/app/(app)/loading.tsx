// Bölüm sayfaları sunucuda çizilir; veri gelene kadar menü yerinde kalır, içerik bunu söyler.

export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <div className="panel flex min-h-44 items-end bg-night p-5 md:p-8">
        <p role="status" className="display text-3xl text-white">
          Yükleniyor…
        </p>
      </div>
      <div aria-hidden="true" className="deck">
        <div className="panel h-72 opacity-60 lg:col-span-8" />
        <div className="panel h-72 opacity-60 lg:col-span-4" />
      </div>
    </div>
  );
}
