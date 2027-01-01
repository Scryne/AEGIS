"use client";

// Kimlik bilgileri: okunur hâli ve düzenleme formu. Yalnız değişen alanlar gönderilir; eski değer
// "Veri kaynakları" çizelgesinde kalır. T.C. kimlik numarası maskeli geldiği için boş görünür ve
// boş bırakılırsa değişmez.

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CountrySelect } from "@/components/country-select";
import type { Entity, IdentifierWarning } from "@/lib/entities";
import { ATTRIBUTE_LABELS } from "@/lib/entities";
import { formatDateOnly } from "@/lib/tarih";
import { countryName } from "@/lib/ulkeler";

type Field = "name" | "taxNumber" | "mersisNumber" | "tradeRegistryNumber" | "leiCode" | "nationalId" | "country" | "incorporationDate" | "birthDate" | "address";

const COMPANY_FIELDS: Field[] = ["name", "taxNumber", "mersisNumber", "tradeRegistryNumber", "leiCode", "incorporationDate", "country", "address"];
const PERSON_FIELDS: Field[] = ["name", "nationalId", "birthDate", "country", "address"];

function currentValues(entity: Entity): Record<Field, string> {
  return {
    name: entity.name,
    taxNumber: entity.tax_number ?? "",
    mersisNumber: entity.mersis_number ?? "",
    tradeRegistryNumber: entity.trade_registry_number ?? "",
    leiCode: entity.lei_code ?? "",
    nationalId: "",
    country: entity.country ?? "",
    incorporationDate: entity.incorporation_date ?? "",
    birthDate: entity.birth_date ?? "",
    address: entity.address ?? "",
  };
}

export function EntityIdentity({ entity, canWrite }: { entity: Entity; canWrite: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState(() => currentValues(entity));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ warnings: IdentifierWarning[]; discrepancies: number } | null>(null);

  const initial = currentValues(entity);
  const fields = entity.schema_type === "Person" ? PERSON_FIELDS : COMPANY_FIELDS;
  const changed = fields.filter((f) => values[f].trim() !== initial[f]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/entities/${entity.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ changes: Object.fromEntries(changed.map((f) => [f, values[f].trim() || null])) }),
      });
      const payload = (await res.json().catch(() => null)) as {
        identifier_warnings?: IdentifierWarning[];
        discrepancies_created?: number;
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setError(payload?.error?.message ?? "Değişiklikler kaydedilemedi.");
        return;
      }
      setSaved({ warnings: payload?.identifier_warnings ?? [], discrepancies: payload?.discrepancies_created ?? 0 });
      setEditing(false);
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  const rows = [
    ["Vergi no", entity.tax_number],
    ["MERSİS no", entity.mersis_number],
    ["Ticaret sicil no", entity.trade_registry_number],
    ["LEI", entity.lei_code],
    ["T.C. kimlik no", entity.national_id_masked],
    ["Ülke", countryName(entity.country)],
    ["Kuruluş tarihi", formatDateOnly(entity.incorporation_date)],
    ["Doğum tarihi", formatDateOnly(entity.birth_date)],
    ["Adres", entity.address],
    ["Aranan biçim", entity.name_normalized],
    ["Not", entity.notes],
  ].filter(([, value]) => value);

  return (
    <section className="panel p-5 md:p-6" aria-labelledby="kimlik-baslik">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="kimlik-baslik" className="section-title">
          Kimlik
        </h2>
        {canWrite && !editing && (
          <button
            type="button"
            onClick={() => {
              setValues(currentValues(entity));
              setSaved(null);
              setError(null);
              setEditing(true);
            }}
            className="btn-quiet btn-small"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            Düzenle
          </button>
        )}
      </div>

      {saved !== null && (
        <div role="status" className={`mb-3 rounded-card p-3.5 text-sm ${saved.warnings.length || saved.discrepancies ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>
          <p className="font-semibold">Değişiklikler kaydedildi.</p>
          {saved.warnings.map((w) => (
            <p key={w.field}>{w.message}</p>
          ))}
          {saved.discrepancies > 0 && <p>{saved.discrepancies} yeni tutarsızlık çıktı; açıklanması gerekiyor.</p>}
        </div>
      )}

      {!editing ? (
        <dl className="rows text-sm">
          {rows.map(([label, value]) => (
            <div key={String(label)} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2">
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <form onSubmit={save} className="space-y-4">
          {fields.map((f) =>
            f === "country" ? (
              <CountrySelect key={f} value={values.country} onChange={(v) => setValues({ ...values, country: v })} />
            ) : (
              <label key={f} className="block">
                <span className="mb-1.5 block text-sm font-semibold">{ATTRIBUTE_LABELS[f]}</span>
                <input
                  type={f === "incorporationDate" || f === "birthDate" ? "date" : "text"}
                  required={f === "name"}
                  maxLength={f === "address" ? 2000 : 512}
                  inputMode={f === "taxNumber" || f === "nationalId" || f === "mersisNumber" ? "numeric" : undefined}
                  value={values[f]}
                  onChange={(e) => setValues({ ...values, [f]: e.target.value })}
                  placeholder={f === "nationalId" && entity.national_id_masked ? `Kayıtlı: ${entity.national_id_masked}` : undefined}
                  className="field"
                />
                {f === "nationalId" && (
                  <span className="mt-1 block text-xs text-muted">Boş bırakırsanız kayıtlı numara değişmez.</span>
                )}
              </label>
            ),
          )}
          <p className="text-xs text-muted">Eski değerler silinmez; veri kaynakları çizelgesinde ve denetim izinde kalır.</p>
          {error !== null && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || changed.length === 0} className="btn-primary">
              {busy ? "Kaydediliyor…" : "Değişiklikleri kaydet"}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn-quiet">
              Vazgeç
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
