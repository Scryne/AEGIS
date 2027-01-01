"use client";

// Eşleşme inceleme (HITL): onayla / gerekçesiyle ele. İki düğme aynı ağırlıktadır; ekran bir
// yönü önermez. Backend eleme kararında gerekçeyi ZORUNLU tutar (MASAK denetiminde "neden elendi"
// cevapsız kalamaz); arayüz aynı kuralı önden uygular ki kullanıcı 400 ile karşılaşmasın.

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useGerekce } from "@/components/gerekce";
import type { MatchCandidate } from "@/lib/screening";

export function MatchReview({
  screeningId,
  candidate,
  nextHref,
}: {
  screeningId: string;
  candidate: Pick<MatchCandidate, "id" | "decision" | "caption">;
  /** Karardan sonra açılacak sıradaki bekleyen aday; yoksa aynı aday kararıyla görünür. */
  nextHref: string | null;
}) {
  const router = useRouter();
  const { note, setNote } = useGerekce();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "confirmed" | "dismissed") {
    if (decision === "dismissed" && !note.trim()) {
      setError("Eleme kararı için gerekçe zorunludur.");
      document.getElementById("karar-gerekcesi")?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/screenings/${screeningId}/candidates/${candidate.id}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision, note: note.trim() || null }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(payload?.error?.message ?? "Karar kaydedilemedi.");
        return;
      }
      setNote("");
      if (nextHref !== null) router.push(nextHref, { scroll: false });
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  // Karar geri alınabilir ama "bekliyor"a döndürülemez (backend kuralı): kararlı adayda
  // yalnız ters yön, "kararı değiştir" diliyle gösterilir.
  const decided = candidate.decision !== "pending";

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="karar-gerekcesi" className="mb-1.5 block text-sm font-semibold">
          {decided ? "Kararı değiştirme gerekçesi" : "Gerekçe"}
        </label>
        <textarea
          id="karar-gerekcesi"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          rows={5}
          aria-invalid={error !== null}
          aria-describedby="karar-notu"
          placeholder="Bu aday neden müşteriniz ya da değil?"
          className="field resize-y"
        />
        {error !== null && (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="grid gap-2">
        {candidate.decision !== "dismissed" && (
          <button type="button" disabled={busy} onClick={() => decide("dismissed")} className="btn-dark w-full">
            <X aria-hidden="true" className="size-4" />
            Farklı, ele
          </button>
        )}
        {candidate.decision !== "confirmed" && (
          <button type="button" disabled={busy} onClick={() => decide("confirmed")} className="btn-dark w-full">
            <Check aria-hidden="true" className="size-4" />
            Aynı, onayla
          </button>
        )}
      </div>
      <p id="karar-notu" className="text-xs text-muted">
        Elemek için gerekçe zorunlu. Adınız, saat ve gerekçe denetim izine yazılır.
      </p>
    </div>
  );
}
