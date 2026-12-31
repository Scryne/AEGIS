"use client";

import { Wordmark } from "@/components/nav-links";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Link from "next/link";

import { apiError } from "@/lib/api-error";
import { safeNext } from "@/lib/oturum";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      // Token httpOnly cookie'ye sunucu tarafında yazılır; JS token görmez.
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        if (response.status === 429) throw new Error("Çok fazla deneme; sonra tekrar deneyin.");
        if (response.status === 401) throw new Error("E-posta veya parola hatalı.");
        if (response.status === 422) throw new Error("E-posta adresini ve parolayı denetleyin.");
        throw new Error(await apiError(response, "Giriş yapılamadı; lütfen sonra tekrar deneyin."));
      }
      router.push(safeNext(searchParams.get("next")));
      router.refresh();
    } catch (err) {
      // Ağ hatasında tarayıcının iletisi İngilizcedir (TypeError); kullanıcıya kendi metnimiz çıkar.
      setError(err instanceof TypeError || !(err instanceof Error) ? "Sunucuya ulaşılamadı; bağlantınızı denetleyin." : err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:grid-rows-1">
      <section className="flex flex-col justify-between gap-8 bg-ink px-6 py-5 text-ink-fg md:p-12">
        <Wordmark inverse />
        <div className="hidden md:block">
          <p className="max-w-md text-2xl leading-snug font-semibold text-balance">
            Kararı siz verirsiniz. AEGIS her kararı kanıtıyla belgeler.
          </p>
          <ul className="mt-6 max-w-md space-y-2.5 text-sm text-ink-muted">
            <li>Sonuç vermeyen tarama hiçbir zaman temiz görünmez.</li>
            <li>Her eşleşme skoru, nedeni ve kaynağıyla gelir.</li>
            <li>Her eylem değiştirilemez denetim izine yazılır.</li>
          </ul>
        </div>
        <p className="hidden text-xs text-ink-muted md:block">
          MASAK yükümlüleri için kurum doğrulama ve tarama çalışma alanı.
        </p>
      </section>
      <div className="flex items-center justify-center p-6 md:p-12">
      <div className="w-full max-w-sm">
        <h1 className="page-title mb-1">Giriş yap</h1>
        <p className="mb-6 text-sm text-muted">Kurum hesabınızla devam edin.</p>
        {searchParams.get("oturum") === "bitti" && error === null && (
          <p role="status" className="mb-4 text-sm text-warning">
            Oturumunuz sona erdi; kaldığınız sayfaya dönmek için yeniden giriş yapın.
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-4" aria-describedby={error !== null ? "giris-hatasi" : undefined}>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-fg">
              E-posta
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-medium text-fg">
              Parola
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </div>
          {error !== null && (
            <p id="giris-hatasi" role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="btn-primary w-full"
          >
            {pending ? "Giriş yapılıyor…" : "Giriş yap"}
          </button>
          <Link href="/reset-password" className="back-link">
            Parolamı unuttum
          </Link>
        </form>
      </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
