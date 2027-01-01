"use client";

// Bağ ekleme ve kaldırma. Kaldırılan bağ denetim izinde kalır. Şirket dosyasında seçilen kayıt
// şirketin ortağı/yöneticisidir; kişi dosyasında tersine, kişi seçilen kayda bağlanır.

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { VarlikSec, type Secilen } from "@/components/varlik-sec";
import { apiError } from "@/lib/api-error";
import { REL_TYPE_LABELS } from "@/lib/entities";

const PAYLI = ["shareholder", "ubo"];

export function RelationshipAdd({ entityId, entityName, isCompany }: { entityId: string; entityName: string; isCompany: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState<Secilen | null>(null);
  const [type, setType] = useState(isCompany ? "shareholder" : "officer");
  const [title, setTitle] = useState("");
  const [percent, setPercent] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-quiet btn-small">
        <Plus aria-hidden="true" className="size-4" />
        Bağ ekle
      </button>
    );
  }

  const withShare = PAYLI.includes(type);
  const share = percent.trim().replace(",", ".");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (other === null) {
      setError("Bağlanacak kaydı seçin.");
      return;
    }
    if (withShare && share !== "" && !(Number(share) >= 0 && Number(share) <= 100)) {
      setError("Pay 0 ile 100 arasında bir sayı olmalı.");
      return;
    }
    const [source, target] = isCompany ? [other.id, entityId] : [entityId, other.id];
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entities/${target}/relationships`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source_entity_id: source,
          rel_type: type,
          role_title: title.trim() || null,
          ownership_percent: withShare && share !== "" ? Number(share) : null,
          start_date: start || null,
          end_date: end || null,
        }),
      });
      if (!res.ok) {
        setError(await apiError(res, "Bağ eklenemedi."));
        return;
      }
      setOpen(false);
      setOther(null);
      setTitle("");
      setPercent("");
      setStart("");
      setEnd("");
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Bağ ekle" className="w-full space-y-4 rounded-card bg-subtle p-4">
      <VarlikSec
        label={isCompany ? "Bağlanacak kişi ya da şirket" : "Bağlı olduğu şirket ya da kişi"}
        value={other}
        onChange={setOther}
        excludeId={entityId}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Bağın türü</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="field">
            {Object.entries(REL_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {withShare ? (
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Pay (%)</span>
            <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="decimal" placeholder="Bilinmiyorsa boş bırakın" className="field" />
          </label>
        ) : (
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Görevi</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="Ör. genel müdür" className="field" />
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Başlangıç</span>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="field" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Bitiş</span>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="field" />
        </label>
      </div>
      {other !== null && (
        <p className="text-sm text-muted">
          Kaydedilecek: <span className="font-semibold text-fg">{isCompany ? other.name : entityName}</span>,{" "}
          <span className="font-semibold text-fg">{isCompany ? entityName : other.name}</span> için{" "}
          {REL_TYPE_LABELS[type].toLocaleLowerCase("tr-TR")}.
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "Ekleniyor…" : "Bağı ekle"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-quiet">
          Vazgeç
        </button>
      </div>
    </form>
  );
}

export function RelationshipRemove({ entityId, relationshipId, name }: { entityId: string; relationshipId: string; name: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entities/${entityId}/relationships/${relationshipId}`, { method: "DELETE" });
      if (!res.ok) {
        setError(await apiError(res, "Bağ kaldırılamadı."));
        return;
      }
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  if (!confirm) {
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        aria-label={`${name} bağını kaldır`}
        title="Bağı kaldır"
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </button>
    );
  }
  return (
    <div className="flex basis-full flex-wrap items-center gap-2 rounded-card bg-danger-soft p-3 text-sm text-danger">
      <span className="min-w-0 flex-1 basis-60">
        {name} ile bağ kaldırılsın mı? Kişi ya da şirket kaydı silinmez; gerçek faydalanıcı hesabının yenilenmesi gerekir.
      </span>
      <button type="button" autoFocus onClick={() => setConfirm(false)} className="btn-quiet btn-small">
        Vazgeç
      </button>
      <button type="button" onClick={remove} disabled={busy} className="btn-dark btn-small">
        {busy ? "Kaldırılıyor…" : "Bağı kaldır"}
      </button>
      {error !== null && (
        <span role="alert" className="basis-full font-semibold">
          {error}
        </span>
      )}
    </div>
  );
}
