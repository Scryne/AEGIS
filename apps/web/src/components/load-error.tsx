"use client";

// Sayfa yüklenemediğinde gösterilen hâl. Boş liste ya da "temiz" sonuçla karışmaması için
// verinin GELMEDİĞİNİ açıkça söyler.

import { useEffect, useTransition } from "react";

export interface LoadErrorProps {
  error: unknown;
  retry: () => void;
}

export function LoadError({ error, retry }: LoadErrorProps) {
  const [pending, startTransition] = useTransition();
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="panel space-y-3 p-6">
      <h1 className="page-title">Sayfa yüklenemedi</h1>
      <p className="max-w-prose text-sm text-muted">
        Veri sunucudan alınamadı. Bu, kayıt olmadığı ya da sonucun temiz çıktığı anlamına gelmez. Biraz sonra
        yeniden deneyin; sürerse sistem yöneticinize haber verin.
      </p>
      {digest !== null && <p className="font-mono text-xs text-muted">Hata kodu: {digest}</p>}
      <button type="button" disabled={pending} onClick={() => startTransition(() => retry())} className="btn-primary">
        {pending ? "Deneniyor…" : "Yeniden dene"}
      </button>
    </div>
  );
}
