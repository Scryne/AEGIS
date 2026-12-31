"use client";

// Ülke, eşleşme skorunu etkiler: yanlış ülke "ülke uyuşmuyor" diye skoru düşürür. Bilinmiyorsa
// boş bırakılabilir; sessizce Türkiye varsayılmaz.

import { COUNTRY_OPTIONS } from "@/lib/ulkeler";

export function CountrySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">Ülke</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="">Bilinmiyor</option>
        {COUNTRY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
