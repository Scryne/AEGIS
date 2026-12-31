"use client";

// Yeni varlık formu — yazarken **mükerrer kayıt kontrolü** yapar.
//
// Kullanıcı unvanı/vergi numarasını girerken /entities/resolve sorulur; aynı şirket
// kütükte varsa kayıt açılmadan önce gösterilir. Mükerrer müşteri kaydı, dosyaların
// ikiye bölünmesine ve tarama geçmişinin kopmasına yol açar — en ucuz önlem, kaydı
// açmadan önce sormaktır.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CountrySelect } from "@/components/country-select";
import type { IdentifierWarning, ResolutionResult } from "@/lib/entities";

export function EntityForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [schemaType, setSchemaType] = useState<"Company" | "Person">("Company");
  const [taxNumber, setTaxNumber] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [address, setAddress] = useState("");
  const [country, setCountry] = useState("tr");
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const [duplicate, setDuplicate] = useState<ResolutionResult | null>(null);
  const [warnings, setWarnings] = useState<IdentifierWarning[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tür değişince diğer türün numarası gizlenir; gizlenen değer gönderilmez.
  const identifiers = {
    tax_number: schemaType === "Company" ? taxNumber.trim() || null : null,
    national_id: schemaType === "Person" ? nationalId.trim() || null : null,
  };

  async function checkDuplicate() {
    if (name.trim().length < 3) {
      setDuplicate(null);
      return;
    }
    try {
      const res = await fetch("/api/v1/entities/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          schema_type: schemaType,
          ...identifiers,
        }),
      });
      if (!res.ok) return;
      const result = (await res.json()) as ResolutionResult;
      setDuplicate(result.candidates.length > 0 ? result : null);
    } catch {
      // Sessiz: mükerrer kontrolü yardımcı bir özelliktir, kayıt açmayı engellemez.
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setWarnings([]);
    setConflictId(null);
    try {
      const res = await fetch("/api/v1/entities", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          schema_type: schemaType,
          ...identifiers,
          address: address.trim() || null,
          country: country || null,
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | {
            entity?: { id: string };
            identifier_warnings?: IdentifierWarning[];
            error?: { message?: string; details?: { entity_id?: string }[] };
          }
        | null;
      if (!res.ok || !payload?.entity) {
        setError(payload?.error?.message ?? "Kayıt oluşturulamadı.");
        setConflictId(payload?.error?.details?.[0]?.entity_id ?? null);
        return;
      }
      if (payload.identifier_warnings?.length) {
        // Kayıt YAPILDI; uyarı okunmadan sayfa değişmez.
        setWarnings(payload.identifier_warnings);
        setCreated({ id: payload.entity.id, name: name.trim() });
        router.refresh();
        return;
      }
      router.push(`/entities/${payload.entity.id}`);
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  if (created !== null) {
    return (
      <div role="status" className="space-y-3 rounded-card border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
        <p>
          <strong className="font-semibold">{created.name} kaydedildi.</strong> Kontrol etmeniz gereken noktalar var:
        </p>
        {warnings.map((warning) => (
          <p key={warning.field}>{warning.message}</p>
        ))}
        <Link href={`/entities/${created.id}`} className="btn-quiet inline-flex">
          Kaydı aç
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            {schemaType === "Company" ? "Ticaret unvanı" : "Ad soyad"}
          </span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={checkDuplicate}
            maxLength={512}
            placeholder={schemaType === "Company" ? "Örn. Yıldız İnşaat San. ve Tic. Ltd. Şti." : undefined}
            className="field"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Tür</span>
          <select
            value={schemaType}
            onChange={(e) => {
              setSchemaType(e.target.value as "Company" | "Person");
              setDuplicate(null);
            }}
            className="field w-auto"
          >
            <option value="Company">Tüzel kişi</option>
            <option value="Person">Gerçek kişi</option>
          </select>
        </label>
      </div>

      {schemaType === "Company" ? (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Vergi numarası</span>
          <input
            value={taxNumber}
            onChange={(e) => setTaxNumber(e.target.value)}
            onBlur={checkDuplicate}
            inputMode="numeric"
            className="field font-mono"
          />
        </label>
      ) : (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">T.C. kimlik numarası</span>
          <input
            value={nationalId}
            onChange={(e) => setNationalId(e.target.value)}
            onBlur={checkDuplicate}
            inputMode="numeric"
            className="field font-mono"
          />
          <span className="mt-1 block text-xs text-muted">
            Şifreli saklanır; ekranlarda yalnız son 4 hanesi görünür.
          </span>
        </label>
      )}

      <CountrySelect value={country} onChange={setCountry} />

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Adres</span>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="field"
        />
      </label>

      {duplicate !== null && (
        <div role="status" className="rounded-card border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
          <strong className="font-semibold">Benzer kayıt(lar) bulundu.</strong>
          <ul className="mt-2 space-y-1">
            {duplicate.candidates.map((candidate) => (
              <li key={candidate.entity_id} className="flex justify-between gap-3">
                <Link href={`/entities/${candidate.entity_id}`} className="underline">
                  {candidate.name}
                </Link>
                <span className="text-xs">{candidate.reason}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs">
            {schemaType === "Company" ? "Aynı şirketse" : "Aynı kişiyse"} mevcut kaydı açın; farklıysa kayda devam edebilirsiniz.
          </p>
        </div>
      )}

      {error !== null && (
        <p role="alert" className="text-sm text-danger">
          {error}
          {conflictId !== null && (
            <>
              {" "}
              <Link href={`/entities/${conflictId}`} className="underline">
                Mevcut kaydı aç
              </Link>
            </>
          )}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="btn-primary"
      >
        {busy ? "Kaydediliyor…" : "Kaydı oluştur"}
      </button>
    </form>
  );
}
