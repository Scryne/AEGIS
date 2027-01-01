import type { ReactNode } from "react";

import { LogoutButton } from "@/components/logout-button";
import { AppShell, type NavItem } from "@/components/nav-links";
import type { CaseSummary } from "@/lib/cases";
import { initials } from "@/lib/metin";
import type { ScreeningOverview } from "@/lib/screening";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser, ROLE_LABELS } from "@/lib/server/user";
import type { Role } from "@/lib/server/user";

// Rol-kapılı gezinme. Taramalar E1.3'te, varlık kütüğü E1.4'te, denetim izi
// görüntüleyicisi E1.5'te açıldı.
//
// Denetçi (auditor) taramaları GÖRÜR ama çalıştıramaz; menü görünürlüğü okuma
// yetkisine göredir, yazma yetkisi sayfa içinde ayrıca kapılıdır. Denetim izi
// analiste kapalıdır (backend'deki RequireAuditRead ile aynı rol kümesi).
const ALL_ROLES: Role[] = ["owner", "compliance_officer", "analyst", "auditor"];
const OVERSIGHT_ROLES: Role[] = ["owner", "compliance_officer", "auditor"];

const NAV: (NavItem & { roles: Role[] })[] = [
  { label: "Panel", href: "/dashboard", group: "Çalışma", roles: ALL_ROLES },
  { label: "Taramalar", href: "/screenings", group: "Çalışma", roles: ALL_ROLES },
  // E3.3: denetçi sonuçları görür, yükleyemez (sayfa içinde kapılı).
  { label: "Toplu Tarama", href: "/batches", group: "Çalışma", roles: ALL_ROLES },
  { label: "Varlıklar", href: "/entities", group: "Çalışma", roles: ALL_ROLES },
  { label: "İzleme", href: "/monitoring", group: "Çalışma", roles: ALL_ROLES },
  // E3.2: denetçi vaka geçmişini görür, değiştiremez (sayfa içinde kapılı).
  { label: "Vakalar", href: "/cases", group: "Çalışma", roles: ALL_ROLES },
  // E2.2: bildirimin varlığı bile gizli (5549 s.K. m.4/2) → yalnız sahip ve uyum görevlisi.
  { label: "ŞİB Taslakları", href: "/sib", group: "Bildirim ve denetim", roles: ["owner", "compliance_officer"] },
  { label: "Denetim İzi", href: "/audit", group: "Bildirim ve denetim", roles: OVERSIGHT_ROLES },
  // E3.6: insan kararlarından ölçüm; analist göremez (backend ile aynı rol kümesi).
  { label: "Eşleşme Kalitesi", href: "/quality", group: "Bildirim ve denetim", roles: OVERSIGHT_ROLES },
  // E3.4: anahtar/webhook yönetimi; analist göremez (backend ile aynı rol kümesi).
  { label: "Entegrasyonlar", href: "/integrations", group: "Hesap", roles: OVERSIGHT_ROLES },
  { label: "Plan ve Kullanım", href: "/plan", group: "Hesap", roles: OVERSIGHT_ROLES },
  // Eşik bandı ve ekip: herkes okur, yazma sahip + uyum görevlisi (API'de RequireSettingsWrite).
  { label: "Ayarlar", href: "/settings", group: "Hesap", roles: ALL_ROLES },
];

/** İş bekleyen kayıt sayısı; okunamadıysa `null` (menüde "?"), 0 diye gösterilmez. */
interface Badge {
  badge: number | null;
  badgeLabel: string;
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [user, overview, cases] = await Promise.all([
    getCurrentUser(),
    serverJson<ScreeningOverview>("/screenings/overview"),
    serverJson<{ summary: CaseSummary }>("/cases?status=open&limit=1"),
  ]);
  const badges: Record<string, Badge> = {
    "/screenings": { badge: overview?.queue_total ?? null, badgeLabel: "tarama iş bekliyor" },
    "/cases": { badge: cases?.summary.open ?? null, badgeLabel: "açık vaka" },
  };
  const items = NAV.filter((item) => item.roles.includes(user.role)).map(({ label, href, group }) => ({
    label,
    href,
    group,
    ...badges[href],
  }));
  const name = user.full_name ?? user.email;

  return (
    <AppShell
      items={items}
      account={
        <div className="flex min-w-0 items-center gap-2.5 px-2">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[#ffd9c4] text-xs font-bold text-[#7a2600]"
          >
            {initials(name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-fg" title={user.email}>
              {name}
            </div>
            <div className="truncate text-xs text-muted">{ROLE_LABELS[user.role]}</div>
          </div>
          <LogoutButton />
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
