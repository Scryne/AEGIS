// Eşleşme ekranlarının ortak parçaları: sözcük hizası, puan halkası, eşik bandı.

import type { AlignedWord } from "@/lib/eslesme";
import { formatScore } from "@/lib/screening";

/** İki adın sözcükleri alt alta; listede ya da kayıtta olmayan sözcük kesik çizgiyle gösterilir. */
export function AdHizasi({ words, ours, theirs }: { words: AlignedWord[]; ours: string; theirs: string }) {
  return (
    <div>
      <p className="sr-only">
        Kayıttaki ad: {ours}. Listedeki ad: {theirs}.
      </p>
      <div aria-hidden="true" className="flex flex-wrap gap-x-2.5 gap-y-3.5 text-sm">
        {words.map((w, i) => (
          <span key={i} className="grid grid-rows-[auto_0.875rem_auto] text-center leading-tight">
            <span className={`font-semibold ${w.state === "missing" ? "text-primary" : "text-fg"}`}>{w.ours ?? "\u00a0"}</span>
            <span
              className={`h-2.5 w-0.5 self-center justify-self-center rounded-full ${
                w.state === "same" ? "bg-success" : w.state === "similar" ? "bg-[#d98a1c]" : "bg-[repeating-linear-gradient(#b93305_0_2px,transparent_2px_4px)]"
              }`}
            />
            <span className={w.state === "missing" ? "text-primary" : "text-muted"}>{w.theirs ?? "\u00a0"}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function PuanHalkasi({ score, thresholds }: { score: number; thresholds: Record<string, number> }) {
  const r = 54;
  const cevre = 2 * Math.PI * r;
  const oran = Math.min(Math.max(score, 0), 1);
  const acil = thresholds.auto_flag_at !== undefined && score >= thresholds.auto_flag_at;
  const elenir = thresholds.auto_dismiss_below !== undefined && score < thresholds.auto_dismiss_below;
  const renk = acil ? "var(--color-accent)" : elenir ? "#9b948a" : "#d98a1c";
  return (
    <div className="relative mx-auto grid size-[8.5rem] place-items-center">
      <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--color-border)" strokeWidth="12" />
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke={renk}
          strokeWidth="12"
          strokeDasharray={`${cevre * oran} ${cevre}`}
        />
      </svg>
      <div className="text-center">
        <div className="display text-[2.375rem] leading-none">{formatScore(score)}</div>
        <div className="mt-0.5 text-xs text-muted">puan</div>
      </div>
    </div>
  );
}

/** Puanın eşik bandındaki yeri: elenir, incelenir, acil. */
export function EsikBandi({ score, thresholds }: { score: number; thresholds: Record<string, number> }) {
  const alt = thresholds.candidate_cutoff ?? 0.5;
  const ele = thresholds.auto_dismiss_below ?? alt;
  const isaret = thresholds.auto_flag_at ?? 1;
  const yer = (v: number) => Math.min(Math.max((v - alt) / (1 - alt || 1), 0), 1) * 100;
  return (
    <div>
      <div aria-hidden="true" className="relative flex h-2 gap-[3px]">
        <i className="rounded-full bg-[#d5cfc7]" style={{ width: `${yer(ele)}%` }} />
        <i className="rounded-full bg-[#f0c987]" style={{ width: `${yer(isaret) - yer(ele)}%` }} />
        <i className="flex-1 rounded-full bg-[#f0a08d]" />
        <u className="absolute -top-1 h-4 w-[3px] -translate-x-1/2 rounded-full bg-fg outline-2 outline-white" style={{ left: `${yer(score)}%` }} />
      </div>
      <dl className="mt-2 flex justify-between gap-2 text-xs text-muted">
        <div>
          <dt className="sr-only">Otomatik eleme sınırı</dt>
          <dd>{formatScore(ele)} altı elenir</dd>
        </div>
        <div className="text-right">
          <dt className="sr-only">Acil inceleme sınırı</dt>
          <dd>{formatScore(isaret)} ve üstü acil</dd>
        </div>
      </dl>
    </div>
  );
}
