"use client";

// Tarama başlatma formu — şirket + (isteğe bağlı) yönetici/gerçek faydalanıcı.
//
// İstek aynı-origin proxy'ye gider (/api/v1/screenings); token tarayıcıya açılmaz.
// 502 yanıtı da bir SONUÇTUR: kayıt oluşmuştur ve kullanıcı "tarama yapılamadı"
// uyarısını görmek üzere detay sayfasına yönlendirilir.

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { CountrySelect } from "@/components/country-select";

interface RelatedSubject {
  name: string;
  role: "officer" | "ubo" | "shareholder";
  type: "person" | "company";
  country: string | null;
}

/** Yeniden taramada formu dolduran önceki koşu; numara maskeli saklandığı için taşınmaz. */
export interface ScreeningFormInitial {
  name: string;
  type: "company" | "person";
  country: string | null;
  related: RelatedSubject[];
}

const ROLE_OPTIONS: { value: RelatedSubject["role"]; label: string }[] = [
  { value: "officer", label: "Yönetici" },
  { value: "ubo", label: "Gerçek faydalanıcı" },
  { value: "shareholder", label: "Ortak" },
];

export function ScreeningForm({ initial }: { initial?: ScreeningFormInitial }) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [subjectType, setSubjectType] = useState<"company" | "person">(initial?.type ?? "company");
  const [taxNumber, setTaxNumber] = useState("");
  const [country, setCountry] = useState(initial ? (initial.country ?? "") : "tr");
  const [related, setRelated] = useState<RelatedSubject[]>(initial?.related ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameId = useId();

  function addRelated() {
    setRelated([...related, { name: "", role: "officer", type: "person", country: null }]);
  }

  function updateRelated(index: number, patch: Partial<RelatedSubject>) {
    setRelated(related.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeRelated(index: number) {
    setRelated(related.filter((_, i) => i !== index));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const identifiers: Record<string, string> = {};
    // Vergi no alanı yalnız tüzel kişide görünür; gizlenen değer sorguya karışmaz.
    if (subjectType === "company" && taxNumber.trim()) identifiers.taxNumber = taxNumber.trim();

    const body = {
      subject: {
        name: name.trim(),
        subject_type: subjectType,
        role: "self",
        country: country || null,
        identifiers,
      },
      related_subjects: related
        .filter((item) => item.name.trim())
        .map((item) => ({
          name: item.name.trim(),
          subject_type: item.type,
          role: item.role,
          // Formda sorulmaz: Türkiye varsaymak yabancı kaydın skorunu düşürürdü.
          country: item.country,
          identifiers: {},
        })),
    };

    try {
      const res = await fetch("/api/v1/screenings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => null)) as
        | { id?: string; error?: { message?: string } }
        | null;

      // 502 = motor erişilemedi. Kayıt yine de oluştu; kullanıcıyı oraya götürüp
      // "tarama YAPILAMADI" uyarısını gösteriyoruz — sessizce "temiz" demiyoruz.
      if (res.ok || (res.status === 502 && payload?.id)) {
        router.push(`/screenings/${payload?.id}`);
        router.refresh();
        return;
      }
      setError(payload?.error?.message ?? "Tarama başlatılamadı.");
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-fg">
            {subjectType === "company" ? "Şirket unvanı" : "Ad soyad"}
          </span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={512}
            placeholder={subjectType === "company" ? "Örn. Yıldız İnşaat San. ve Tic. Ltd. Şti." : undefined}
            className="field"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-fg">Tür</span>
          <select
            value={subjectType}
            onChange={(e) => setSubjectType(e.target.value as "company" | "person")}
            className="field w-auto"
          >
            <option value="company">Tüzel kişi</option>
            <option value="person">Gerçek kişi</option>
          </select>
        </label>
      </div>

      <CountrySelect value={country} onChange={setCountry} />

      {subjectType === "company" && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-fg">
            Vergi numarası (isteğe bağlı)
          </span>
          <input
            value={taxNumber}
            onChange={(e) => setTaxNumber(e.target.value)}
            inputMode="numeric"
            className="field font-mono"
          />
          <span className="mt-1 block text-xs text-muted">
            Numara yalnız sorguda kullanılır; kayıtta maskeli saklanır.
          </span>
        </label>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">
            Birlikte taranacak kişiler (yönetici / gerçek faydalanıcı)
          </span>
          <button
            type="button"
            onClick={addRelated}
            className="btn-quiet btn-small shrink-0"
          >
            <Plus aria-hidden="true" className="size-4" />
            Kişi ekle
          </button>
        </div>
        {related.map((item, index) => (
          <div key={index} className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-2 sm:grid-cols-[minmax(0,1fr)_auto_2.75rem]">
            <input
              value={item.name}
              onChange={(e) => updateRelated(index, { name: e.target.value })}
              placeholder="Ad soyad"
              aria-label={`${index + 1}. kişinin adı soyadı`}
              id={`${nameId}-${index}`}
              className="field max-sm:col-span-2"
            />
            <select
              aria-label={`${index + 1}. kişinin rolü`}
              value={item.role}
              onChange={(e) =>
                updateRelated(index, { role: e.target.value as RelatedSubject["role"] })
              }
              className="field"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => removeRelated(index)}
              className="grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
              aria-label={`${index + 1}. kişiyi kaldır`}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        ))}
      </div>

      {error !== null && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="btn-primary w-full"
      >
        {busy ? "Taranıyor…" : "Taramayı başlat"}
      </button>
    </form>
  );
}
