"use client";

// Dosya indirme: rapor ve belge aynı-origin API'den gelir. Nesne deposu dışarıya kapalıdır,
// bu yüzden imzalı depo bağlantısı kullanılmaz. Sunucu dosyayı kaydın SHA-256 özetiyle
// karşılaştırır; tutmazsa dosya verilmez ve nedeni burada görünür.

import { Download } from "lucide-react";
import { useState } from "react";

function nameFrom(disposition: string | null): string | null {
  if (disposition === null) return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded !== undefined) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return null;
    }
  }
  return /filename="([^"]+)"/i.exec(disposition)?.[1] ?? null;
}

export function FileDownload({ href, fallbackName, label }: { href: string; fallbackName: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(href);
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(payload?.error?.message ?? "Dosya indirilemedi.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = nameFrom(res.headers.get("content-disposition")) ?? fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0 text-right">
      <button
        type="button"
        disabled={busy}
        onClick={download}
        aria-label={label}
        className="btn-quiet btn-small"
      >
        <Download aria-hidden="true" className="size-3.5" />
        {busy ? "Hazırlanıyor…" : "İndir"}
      </button>
      {error !== null && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
