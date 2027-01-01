"use client";

// Kabuk: solda sayfalar. Genişte sabit sütun, dar ekranda çekmece. Arama Varlıklar'da arar;
// "/" tuşu aramaya götürür. Sayaçlar iş bekleyen sayfaları gösterir.

import {
  Activity,
  Briefcase,
  Building2,
  CreditCard,
  FileLock2,
  Gauge,
  Layers,
  LayoutDashboard,
  Menu,
  Plug,
  ScanSearch,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface NavItem {
  label: string;
  href: string;
  group: string;
  /** İş bekleyen kayıt sayısı; okunamadıysa verilmez (0 diye gösterilmez). */
  /** `null`: sayı okunamadı. */
  badge?: number | null;
  badgeLabel?: string;
}

const ICONS: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/screenings": ScanSearch,
  "/batches": Layers,
  "/entities": Building2,
  "/monitoring": Activity,
  "/cases": Briefcase,
  "/sib": FileLock2,
  "/audit": ScrollText,
  "/quality": Gauge,
  "/integrations": Plug,
  "/plan": CreditCard,
  "/settings": Settings,
};

export function Wordmark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`display inline-flex items-center gap-2.5 text-[1.3125rem] ${inverse ? "text-white" : "text-fg"}`}>
      <ShieldCheck aria-hidden="true" className={`size-6 ${inverse ? "text-ember" : "text-accent"}`} />
      AEGIS
    </span>
  );
}

function Arama({ kisayol = false }: { kisayol?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!kisayol) return;
    const onKey = (event: KeyboardEvent) => {
      const hedef = event.target as HTMLElement;
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (hedef.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(hedef.tagName)) return;
      if (ref.current === null || ref.current.offsetParent === null) return;
      event.preventDefault();
      ref.current.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [kisayol]);
  return (
    <form action="/entities" role="search" aria-label="Hızlı arama" className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        ref={ref}
        type="search"
        name="q"
        aria-label="Varlıklarda ara"
        placeholder="Varlık ara"
        className="field border-transparent bg-surface pr-9 pl-9"
      />
      <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 lg:block">
        /
      </kbd>
    </form>
  );
}

function Links({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((item) => item.group))];
  return (
    <nav aria-label="Ana menü" className="space-y-4 lg:[@media(max-height:50rem)]:space-y-2.5">
      {groups.map((group) => (
        <div key={group}>
          <div className="px-3 pb-1 text-xs text-muted">{group}</div>
          <ul>
            {items
              .filter((item) => item.group === group)
              .map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = ICONS[item.href];
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-10 items-center gap-2.5 rounded-md px-3 text-sm font-[560] transition-colors lg:min-h-9 lg:[@media(max-height:50rem)]:min-h-8 ${
                        active ? "bg-fg text-white" : "text-[#453f38] hover:bg-border"
                      }`}
                    >
                      {Icon && <Icon aria-hidden="true" className={`size-[1.125rem] shrink-0 ${active ? "text-ember" : ""}`} strokeWidth={1.9} />}
                      {item.label}
                      {item.badge === null && (
                        <span className={`ml-auto text-xs font-bold ${active ? "text-white" : "text-muted"}`} title="Sayı yüklenemedi">
                          <span aria-hidden="true">?</span>
                          <span className="sr-only"> sayı yüklenemedi</span>
                        </span>
                      )}
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span className={`ml-auto text-xs font-bold ${active ? "text-ember" : "text-primary"}`}>
                          {item.badge.toLocaleString("tr-TR")}
                          <span className="sr-only"> {item.badgeLabel}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ items, account, children }: { items: NavItem[]; account: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const trigger = openRef.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab" || !drawerRef.current) return;
      // Odak çekmecede kalır; arkadaki sayfa o sırada görünmüyor.
      const list = drawerRef.current.querySelectorAll<HTMLElement>("a[href], button:not([tabindex='-1']), input");
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      trigger?.focus();
    };
  }, [open]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.25rem_minmax(0,1fr)]">
      <a
        href="#icerik"
        className="sr-only z-50 rounded-full bg-fg px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        İçeriğe geç
      </a>
      <aside aria-label="Yan menü" className="sticky top-0 hidden h-dvh flex-col gap-4 pt-5 pb-3 pl-3 lg:flex [@media(max-height:50rem)]:gap-3 [@media(max-height:50rem)]:pt-4">
        <Link href="/dashboard" aria-label="AEGIS, panele git" className="self-start rounded-md px-3">
          <Wordmark />
        </Link>
        <Arama kisayol />
        {/* Yalnız menü kayar; logo, arama ve hesap yerinde durur. */}
        <div className="ince-kaydirma min-h-0 flex-1 overflow-y-auto">
          <Links items={items} />
        </div>
        <div className="shrink-0">{account}</div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menü">
          <button
            type="button"
            aria-label="Menüyü kapat"
            tabIndex={-1}
            className="absolute inset-0 bg-night/55"
            onClick={() => setOpen(false)}
          />
          <div
            ref={drawerRef}
            className="absolute inset-y-0 left-0 flex w-[19rem] max-w-[88vw] flex-col gap-4 overflow-y-auto overscroll-contain bg-bg px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between pl-3">
              <Wordmark />
              <button
                ref={closeRef}
                type="button"
                aria-label="Menüyü kapat"
                onClick={() => setOpen(false)}
                className="grid size-11 place-items-center rounded-full hover:bg-border"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <Arama />
            <Links items={items} onNavigate={() => setOpen(false)} />
            <div className="mt-auto pt-2">{account}</div>
          </div>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-bg/95 px-3.5 lg:hidden">
          <Link href="/dashboard" aria-label="AEGIS, panele git">
            <Wordmark />
          </Link>
          <button ref={openRef} type="button" aria-expanded={open} onClick={() => setOpen(true)} className="btn-quiet btn-small border-transparent">
            <Menu aria-hidden="true" className="size-4" />
            Menü
          </button>
        </header>
        <main id="icerik" tabIndex={-1} className="px-2 pb-4 outline-none lg:px-5 lg:py-3">
          {children}
        </main>
      </div>
    </div>
  );
}
