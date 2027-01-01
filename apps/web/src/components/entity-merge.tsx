"use client";

// Mükerrer kaydı bu kayda katma. Geri alınamaz; bu yüzden hangi kaydın kalacağı açık yazılır ve
// onay kutusu istenir. Yalnız sahip ve uyum görevlisine görünür (sunucu da denetler).

import { useRouter } from "next/navigation";
import { useState } from "react";

import { VarlikSec, type Secilen } from "@/components/varlik-sec";
import { apiError } from "@/lib/api-error";

export function EntityMerge({ entityId, entityName, schemaType }: { entityId: string; entityName: string; schemaType: string }) {
  const router = useRouter();
  const [source, setSource] = useState<Secilen | null>(null);
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function merge(event: React.FormEvent) {
    event.preventDefault();
    if (source === null) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entities/${entityId}/merge`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source_entity_id: source.id, note: note.trim() || null }),
      });
      if (!res.ok) {
        setError(await apiError(res, "Kayıtlar birleştirilemedi."));
        return;
      }
      setDone(source.name);
      setSource(null);
      setNote("");
      setSure(false);
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel group p-5 md:p-6">
      <summary className="section-title">Mükerrer kaydı birleştir</summary>
      <form onSubmit={merge} className="mt-3 space-y-4">
        <p className="text-sm text-muted">
          Aynı {schemaType === "Person" ? "kişi" : "şirket"} için iki kayıt açıldıysa ötekini bu kayda katın. Belgeleri, bağları ve
          taramaları buraya taşınır.
        </p>
        {done !== null && (
          <p role="status" className="rounded-card bg-success-soft p-3.5 text-sm text-success">
            {done} bu kayda katıldı.
          </p>
        )}
        <VarlikSec label="Bu kayda katılacak kayıt" value={source} onChange={setSource} excludeId={entityId} schemaType={schemaType} />
        {source !== null && (
          <>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Not (isteğe bağlı)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} className="field" />
            </label>
            <label className="flex items-start gap-2.5 rounded-card bg-danger-soft p-3.5 text-sm text-danger">
              <input type="checkbox" required checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 size-4 shrink-0" />
              <span>
                <strong>{source.name}</strong> kapanacak, <strong>{entityName}</strong> kalacak. Bunun geri alınamayacağını biliyorum.
              </span>
            </label>
          </>
        )}
        {error !== null && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || source === null || !sure} className="btn-dark">
          {busy ? "Birleştiriliyor…" : "Kayıtları birleştir"}
        </button>
      </form>
    </details>
  );
}
