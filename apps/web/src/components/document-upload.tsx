"use client";

// Belge yükleme — imza sirküleri / faaliyet belgesi / Ticaret Sicil Gazetesi.
//
// Gazete seçildiğinde sayı/tarih/bağlantı alanları açılır: Revizyon R1 gereği otomatik
// gazete sorgusu YOKTUR, kullanıcı kaynağı elle bildirir ve bu bilgi raporda kanıt
// referansı olarak görünür.

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const DOC_TYPES = [
  { value: "imza_sirkuleri", label: "İmza sirküleri" },
  { value: "faaliyet_belgesi", label: "Faaliyet belgesi" },
  { value: "ortaklik_yapisi", label: "Ortaklık yapısı (pay defteri, ortaklar tablosu)" },
  { value: "ticaret_sicil_gazetesi", label: "Ticaret Sicil Gazetesi" },
  { value: "other", label: "Diğer (çıkarım yapılmaz)" },
] as const;

export function DocumentUpload({ entityId }: { entityId: string }) {
  const router = useRouter();
  const [docType, setDocType] = useState<string>("faaliyet_belgesi");
  const [file, setFile] = useState<File | null>(null);
  const [issueNumber, setIssueNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [gazetteUrl, setGazetteUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isGazette = docType === "ticaret_sicil_gazetesi";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (file === null) return;
    setBusy(true);
    setError(null);
    setDone(null);

    const form = new FormData();
    form.append("file", file);
    form.append("entity_id", entityId);
    form.append("doc_type", docType);
    if (isGazette) {
      if (issueNumber.trim()) form.append("gazette_issue_number", issueNumber.trim());
      if (issueDate) form.append("gazette_issue_date", issueDate);
      if (gazetteUrl.trim()) form.append("gazette_url", gazetteUrl.trim());
    }

    try {
      const res = await fetch("/api/v1/documents", { method: "POST", body: form });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(payload?.error?.message ?? "Belge yüklenemedi.");
        return;
      }
      setDone(
        docType === "other"
          ? `${file.name} yüklendi. Bu türden bilgi çıkarılmaz.`
          : `${file.name} yüklendi; içindeki bilgiler öneri olarak onayınıza gelecek.`,
      );
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setIssueNumber("");
      setIssueDate("");
      setGazetteUrl("");
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Belge türü</span>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="field"
          >
            {DOC_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Dosya</span>
          <input
            ref={fileRef}
            required
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.txt"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-muted file:mr-3 file:min-h-9 file:rounded-md file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-fg hover:file:bg-subtle"
          />
        </label>
      </div>

      {isGazette && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Gazete sayısı</span>
            <input
              value={issueNumber}
              onChange={(e) => setIssueNumber(e.target.value)}
              className="field"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Yayım tarihi</span>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="field"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Bağlantı</span>
            <input
              type="url"
              value={gazetteUrl}
              onChange={(e) => setGazetteUrl(e.target.value)}
              placeholder="https://www.ticaretsicil.gov.tr/..."
              className="field"
            />
          </label>
        </div>
      )}

      {error !== null && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {done !== null && (
        <p role="status" className="text-sm text-success">
          {done}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || file === null}
        className="btn-quiet"
      >
        {busy ? "Yükleniyor…" : "Belgeyi yükle"}
      </button>
    </form>
  );
}
