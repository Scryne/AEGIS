// Aktif kullanıcı çözümleme (sunucu tarafı) — cookie'deki token ile /auth/me.

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { safeNext } from "@/lib/oturum";
import { serverFetch } from "@/lib/server/backend";
import { PATH_HEADER } from "@/lib/server/user-path";

export type Role = "owner" | "compliance_officer" | "analyst" | "auditor";

export interface CurrentUser {
  id: string;
  email: string;
  full_name: string | null;
  tenant_id: string;
  role: Role;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Sahip",
  compliance_officer: "Uyum Görevlisi",
  analyst: "Analist",
  auditor: "Denetçi (salt-okunur)",
};

/**
 * /auth/me çağırır. Yalnız 401 oturumun bittiği anlamına gelir ve girişe gönderir; sunucu
 * hatası ya da hız sınırı kullanıcıyı oturumundan atmaz, hata sayfasına düşer.
 * İstek başına bir kez çalışır (düzen ve sayfa aynı sonucu paylaşır).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const res = await serverFetch("/auth/me");
  if (res.status === 401) {
    const next = safeNext((await headers()).get(PATH_HEADER));
    redirect(`/login?${new URLSearchParams({ oturum: "bitti", next })}`);
  }
  if (!res.ok) throw new Error("Oturum bilgisi alınamadı.");
  return (await res.json()) as CurrentUser;
});
