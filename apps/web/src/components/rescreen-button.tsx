"use client";

// "Yeniden tara": sonuç vermeyen (ya da eskiyen) koşuyu aynı öznelerle yeniden başlatır. Eski koşu
// silinmez, geçmişte kalır. Kütük kaydına bağlı koşuda kaydın bugünkü hâli taranır.

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { SubjectSnapshot } from "@/lib/screening";

/** Tek istekte taranabilen özne sayısı; fazlası arka planda koşar (sunucudaki sınırla aynı). */
const SYNC_LIMIT = 5;

export function RescreenButton({
  screeningId,
  entityId,
  subjects,
  className = "btn-primary",
}: {
  screeningId: string;
  entityId: string | null;
  subjects: SubjectSnapshot[];
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Numara kayıtta maskeli durur: aynı sorguyu kurmak için kullanıcıdan yeniden istenir.
  if (entityId === null && subjects.some((s) => Object.keys(s.identifiers).length > 0)) {
    return (
      <Link href={`/screenings?yeniden=${screeningId}`} className={className}>
        <RotateCw aria-hidden="true" className="size-4" />
        Yeniden tara
      </Link>
    );
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const [main, ...related] = subjects.map((s) => ({
        name: s.name,
        subject_type: s.type,
        role: s.role,
        country: s.country,
        identifiers: {},
      }));
      const res =
        entityId !== null
          ? await fetch(`/api/v1/screenings/from-entity/${entityId}`, { method: "POST" })
          : await fetch(subjects.length > SYNC_LIMIT ? "/api/v1/screenings/deep" : "/api/v1/screenings", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ subject: main, related_subjects: related }),
            });
      const payload = (await res.json().catch(() => null)) as { id?: string; error?: { message?: string } } | null;
      // 502 = motor yine yanıt vermedi; kayıt oluştu ve "sonuç YOK" olarak orada görünür.
      if (payload?.id && (res.ok || res.status === 502)) {
        router.push(`/screenings/${payload.id}`);
        router.refresh();
        return;
      }
      setError(payload?.error?.message ?? "Tarama başlatılamadı.");
    } catch {
      setError("Sunucuya ulaşılamadı.");
    }
    setBusy(false);
  }

  return (
    <span className="inline-flex flex-col items-start gap-1.5">
      <button type="button" onClick={run} disabled={busy} className={className}>
        <RotateCw aria-hidden="true" className="size-4" />
        {busy ? "Taranıyor…" : "Yeniden tara"}
      </button>
      {error !== null && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
