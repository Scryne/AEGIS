"use client";

// İzleme anahtarı (E2.4): açıkken varlık her gece yeni veri kümesiyle yeniden taranır ve
// önceki koşuya göre önemli bir fark "İzleme" sayfasında alarm olarak görünür.

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Anahtar } from "@/components/anahtar";
import { apiError } from "@/lib/api-error";

export function MonitoringToggle({ entityId, monitored }: { entityId: string; monitored: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entities/${entityId}/monitoring`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monitored: !monitored }),
      });
      if (!res.ok) {
        setError(await apiError(res, "İzleme durumu değiştirilemedi."));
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
        <p className="font-semibold">Sürekli izleme</p>
        <p className="text-sm text-muted">
          {monitored
            ? "Her gece yeni liste verisiyle yeniden taranıyor; fark çıkarsa İzleme sayfasında alarm görünür."
            : "Kapalı. Açarsanız her gece yeniden taranır ve önceki sonuçla karşılaştırılır."}
        </p>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
      <Anahtar on={monitored} label="Sürekli izleme" busy={busy} onToggle={toggle} />
    </div>
  );
}
