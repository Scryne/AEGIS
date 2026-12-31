"use client";

// Düzenin kendisi yüklenemezse (oturum bilgisi alınamadı) menü de çizilemez; bu sayfa görünür.

import { LoadError, type LoadErrorProps } from "@/components/load-error";
import { Wordmark } from "@/components/nav-links";

export default function RootError(props: LoadErrorProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 p-6">
      <Wordmark />
      <LoadError {...props} />
    </main>
  );
}
