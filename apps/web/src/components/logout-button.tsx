"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function logout() {
    setBusy(true);
    setFailed(false);
    try {
      // Oturum cookie'sini yalnız sunucu silebilir: silinmeden "çıkıldı" gibi davranılmaz.
      const res = await fetch("/api/session", { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      router.push("/login");
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      {failed && (
        <span role="alert" className="text-xs text-danger">
          Çıkış yapılamadı; yeniden deneyin.
        </span>
      )}
      <button type="button" onClick={logout} disabled={busy} className="btn-quiet">
        Çıkış
      </button>
    </div>
  );
}
