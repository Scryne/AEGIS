// Bölüm sayfaları sunucuda çizilir; veri gelene kadar menü yerinde kalır, içerik bunu söyler.

export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <p role="status" className="panel p-6 text-sm text-muted">
        Yükleniyor…
      </p>
    </div>
  );
}
