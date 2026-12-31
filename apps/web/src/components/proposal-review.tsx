"use client";

// Çıkarım önerisi incelemesi — kabul et / reddet.
//
// Revizyon R2: belgeden çıkan hiçbir şey onaysız kütüğe girmez. Kullanıcı kanıt metnini
// görerek karar verir. Kişi önerisinde kütükte benzer ad varsa backend 409 döner ve adayları
// listeler; aynı kişi olup olmadığına kullanıcı karar verir: birine bağlar ya da yeni kayıt açar.

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ExtractionProposal } from "@/lib/entities";
import { attributeLabel } from "@/lib/entities";
import { formatScore } from "@/lib/screening";

interface Candidate {
  entity_id: string;
  name: string;
  similarity: number;
  reason: string;
}

function describe(proposal: ExtractionProposal): string {
  if (proposal.kind === "attribute") {
    const name = String(proposal.payload.name ?? "");
    return `${attributeLabel(name)}: ${String(proposal.payload.value ?? "")}`;
  }
  const person = String(proposal.payload.person_name ?? "");
  if (typeof proposal.payload.ownership_percent === "number") {
    const kind = proposal.payload.is_company ? "şirket ortak" : "ortak";
    return `${person} — ${kind}, %${proposal.payload.ownership_percent.toLocaleString("tr-TR")} pay`;
  }
  const role = proposal.payload.role_title ? ` — ${String(proposal.payload.role_title)}` : "";
  const tckn = proposal.payload.national_id
    ? ` (TCKN ${String(proposal.payload.national_id)})`
    : "";
  return `${person}${tckn}${role}`;
}

export function ProposalReview({ proposal, canWrite }: { proposal: ExtractionProposal; canWrite: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);

  async function decide(
    decision: "accepted" | "rejected",
    person: { linkEntityId?: string; createNew?: boolean } = {},
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/documents/${proposal.document_id}/proposals/${proposal.id}/decision`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            decision,
            note: note.trim() || null,
            link_entity_id: person.linkEntityId ?? null,
            create_new: person.createNew ?? false,
          }),
        },
      );
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as {
          error?: { message?: string; details?: Partial<Candidate>[] | null };
        } | null;
        // 409'un başka nedenleri de var (karar verilmiş öneri, kimlik no çakışması): aday
        // listesi yalnız sunucu gerçekten aday verdiyse gösterilir.
        const found = (payload?.error?.details ?? []).filter((c): c is Candidate => Boolean(c.entity_id && c.name));
        setCandidates(res.status === 409 && found.length > 0 ? found : null);
        setError(payload?.error?.message ?? "Karar kaydedilemedi.");
        return;
      }
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  const decided = proposal.status !== "pending";

  return (
    <li className="rounded-card border border-border bg-bg p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-fg">{describe(proposal)}</div>
          <div className="mt-0.5 text-xs text-muted">
            {proposal.kind === "attribute" ? "Öznitelik" : "Kişi bağı"} · güven{" "}
            {formatScore(proposal.confidence)}
            {proposal.page_number !== null && ` · sayfa ${proposal.page_number}`}
          </div>
        </div>
        <span
          className={`shrink-0 rounded border px-2 py-0.5 text-xs ${
            proposal.status === "accepted"
              ? "border-success/40 bg-success-soft text-success"
              : proposal.status === "rejected"
                ? "border-border text-muted"
                : "border-warning/40 bg-warning-soft text-warning"
          }`}
        >
          {proposal.status === "accepted"
            ? "Kabul edildi"
            : proposal.status === "rejected"
              ? "Reddedildi"
              : "Onay bekliyor"}
        </span>
      </div>

      {proposal.evidence_text !== null && (
        <pre className="mt-2 overflow-x-auto rounded bg-surface p-2 font-mono text-[11px] whitespace-pre-wrap text-muted">
          {proposal.evidence_text}
        </pre>
      )}

      {proposal.review_note !== null && (
        <p className="mt-2 text-xs text-muted">
          <span className="font-medium">Not:</span> {proposal.review_note}
        </p>
      )}

      {candidates !== null && candidates.length > 0 && (
        <ul className="mt-2 space-y-1">
          {candidates.map((candidate) => (
            <li key={candidate.entity_id} className="flex items-center justify-between gap-2">
              <span className="text-xs text-fg">
                {candidate.name} <span className="text-muted">({candidate.reason})</span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => decide("accepted", { linkEntityId: candidate.entity_id })}
                className="rounded border border-border px-2 py-0.5 text-xs text-fg"
              >
                Buna bağla
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              disabled={busy}
              onClick={() => decide("accepted", { createNew: true })}
              className="rounded border border-border px-2 py-0.5 text-xs text-fg"
            >
              {candidates.length === 1 ? "Bu kişi değil, yeni kayıt aç" : "Hiçbiri değil, yeni kayıt aç"}
            </button>
          </li>
        </ul>
      )}

      {!decided && canWrite && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label={`Karar notu: ${describe(proposal)}`}
            maxLength={2000}
            placeholder="Karar notu (isteğe bağlı)"
            className="field"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => decide("accepted")}
              className="btn-primary"
            >
              Kabul et
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => decide("rejected")}
              className="btn-quiet"
            >
              Reddet
            </button>
          </div>
        </div>
      )}

      {error !== null && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
