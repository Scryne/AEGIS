"use client";

// Karşılaştırma ile karar paneli arasındaki tek bağ: "+" düğmesi bulguyu gerekçeye ekler/çıkarır.

import { Check, Plus } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";

interface Gerekce {
  note: string;
  setNote: (note: string) => void;
}

const GerekceContext = createContext<Gerekce | null>(null);

export function GerekceProvider({ children }: { children: ReactNode }) {
  const [note, setNote] = useState("");
  return <GerekceContext value={{ note, setNote }}>{children}</GerekceContext>;
}

export function useGerekce(): Gerekce {
  const value = useContext(GerekceContext);
  if (value === null) throw new Error("useGerekce, GerekceProvider içinde kullanılır.");
  return value;
}

export function BulguEkle({ sentence, label }: { sentence: string; label: string }) {
  const { note, setNote } = useGerekce();
  const added = note.includes(sentence);
  return (
    <button
      type="button"
      aria-pressed={added}
      aria-label={`${label} bulgusunu gerekçeye ekle`}
      title={added ? "Gerekçeden çıkar" : "Gerekçeye ekle"}
      onClick={() => setNote((added ? note.replace(sentence, "") : `${note} ${sentence}`).replace(/ {2,}/g, " ").trim())}
      className={`relative grid size-7 shrink-0 place-items-center rounded-full transition-colors before:absolute before:-inset-2 ${
        added ? "bg-action text-white" : "bg-[#e2ddd6] text-fg hover:bg-border-strong"
      }`}
    >
      {added ? <Check aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-3.5" />}
    </button>
  );
}
