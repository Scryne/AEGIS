// Açık/kapalı anahtarı: durum renkle değil, düğmenin yeri ve yanındaki metinle okunur.

export function Anahtar({ on, label, busy, onToggle }: { on: boolean; label: string; busy: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      disabled={busy}
      className="relative flex min-h-9 shrink-0 items-center gap-2.5 text-sm font-semibold disabled:opacity-60"
    >
      <span aria-hidden="true">{on ? "Açık" : "Kapalı"}</span>
      <span aria-hidden="true" className={`relative h-7 w-12 rounded-full transition-colors ${on ? "bg-action" : "bg-[#8d867c]"}`}>
        <span className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}
