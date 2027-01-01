"use client";

// Kütükten kayıt seçme: bağ eklerken ve birleştirirken. Ad yazılır, çıkan kayıtlardan biri seçilir.

import { Search, X } from "lucide-react";
import { useEffect, useId, useState } from "react";

import type { Entity, EntityList } from "@/lib/entities";

export type Secilen = Pick<Entity, "id" | "name" | "schema_type">;

export function VarlikSec({
  label,
  value,
  onChange,
  excludeId,
  schemaType,
}: {
  label: string;
  value: Secilen | null;
  onChange: (entity: Secilen | null) => void;
  excludeId: string;
  schemaType?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; items: Entity[] | null } | null>(null);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: term, limit: "8" });
      if (schemaType) params.set("schema_type", schemaType);
      try {
        const res = await fetch(`/api/v1/entities?${params}`, { signal: abort.signal });
        setResult({ query: term, items: res.ok ? ((await res.json()) as EntityList).items : null });
      } catch {
        if (!abort.signal.aborted) setResult({ query: term, items: null });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term, schemaType]);

  if (value !== null) {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-semibold">{label}</span>
        <div className="flex items-center justify-between gap-2 rounded-md bg-subtle py-1 pr-1 pl-3.5">
          <span className="min-w-0 font-semibold break-words">{value.name}</span>
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Başka kayıt seç"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:text-fg"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  const fresh = term.length >= 2 && result?.query === term ? result : null;
  const items = (fresh?.items ?? []).filter((e) => e.id !== excludeId && e.status !== "merged");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ad ya da unvan yazın"
          className="field pl-10"
        />
      </div>
      <div role="status" className="text-sm text-muted">
        {fresh?.items === null && <p className="mt-2 text-danger">Kayıtlar aranamadı. Yeniden deneyin.</p>}
        {fresh && fresh.items !== null && items.length === 0 && (
          <p className="mt-2">Bu adla kayıt yok. Önce Varlıklar sayfasından kaydı açın.</p>
        )}
      </div>
      {items.length > 0 && (
        <ul className="rows mt-2 overflow-hidden rounded-md border border-border">
          {items.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  onChange({ id: e.id, name: e.name, schema_type: e.schema_type });
                  setQuery("");
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm hover:bg-subtle"
              >
                <span className="min-w-0 font-semibold break-words">{e.name}</span>
                <span className="shrink-0 text-muted">
                  {e.tax_number ?? e.national_id_masked ?? (e.schema_type === "Person" ? "Gerçek kişi" : "Tüzel kişi")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
