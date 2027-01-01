"use client";

import { LogOut } from "lucide-react";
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
      const { revoked } = (await res.json()) as { revoked: boolean };
      router.push(revoked ? "/login?oturum=kapandi" : "/login?oturum=yarim");
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="relative shrink-0">
      {failed && (
        <span
          role="alert"
          className="absolute right-0 bottom-full mb-2 w-52 rounded-card bg-danger-soft p-3 text-xs text-danger"
        >
          Çıkış yapılamadı; yeniden deneyin.
        </span>
      )}
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        aria-label="Çıkış yap"
        title="Çıkış yap"
        className="grid size-10 place-items-center rounded-md text-muted transition-colors hover:bg-border hover:text-fg disabled:opacity-50"
      >
        <LogOut aria-hidden="true" className="size-[1.125rem]" strokeWidth={1.9} />
      </button>
    </div>
  );
}
