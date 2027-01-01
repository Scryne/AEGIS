"use client";

// Adaylar arasında önceki/sonraki: düğmeler ve J/K tuşları.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AdayGezinme({ prev, next }: { prev: string; next: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement).tagName)) return;
      const key = event.key.toLowerCase();
      if (key === "j") router.push(next, { scroll: false });
      if (key === "k") router.push(prev, { scroll: false });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, prev, next]);
  return (
    <nav aria-label="Adaylar arasında geçiş" className="grid grid-cols-2 gap-2">
      <Link href={prev} scroll={false} className="btn-quiet">
        Önceki <kbd className="max-lg:hidden">K</kbd>
      </Link>
      <Link href={next} scroll={false} className="btn-quiet">
        Sonraki <kbd className="max-lg:hidden">J</kbd>
      </Link>
    </nav>
  );
}
