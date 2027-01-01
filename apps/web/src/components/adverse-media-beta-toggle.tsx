"use client";

// Olumsuz haber betası anahtarı (E2.5): yalnız hesap sahibi açar; kapatmak adayları silmez.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Anahtar } from "@/components/anahtar";
import { apiError } from "@/lib/api-error";

export function AdverseMediaBetaToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/adverse-media/beta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      });
      if (!res.ok) {
        setError(await apiError(res, "Beta durumu değiştirilemedi."));
        return;
      }
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-semibold">Olumsuz haber taraması (beta)</p>
        <p className="max-w-prose text-sm text-muted">
          Varlık sayfasında Türkçe haber başlıklarını adla arar. Sonuçlar risk puanına girmez; her
          aday için ilgili/ilgisiz kararını ekibiniz verir.
        </p>
        <p className="mt-2 max-w-prose rounded-card bg-warning-soft p-3.5 text-sm text-warning">
          Aramada kişi ve şirket adları Google News&apos;e gönderilir. {enabled ? "Kapatırsanız yeni arama yapılmaz, bulunan adaylar kalır." : "Açmadan önce kurumunuzun veri aktarım kurallarına uyduğundan emin olun."}
        </p>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
      <Anahtar on={enabled} label="Olumsuz haber betası" busy={busy} onToggle={toggle} />
    </div>
  );
}
