"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Arka planda iş sürerken sayfayı birkaç saniyede bir tazeler (açık formlar korunur). */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}
