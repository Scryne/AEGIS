"use client";

import { KapiDuzeni } from "@/components/kapi-duzeni";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Link from "next/link";

import { apiError } from "@/lib/api-error";
import { safeNext } from "@/lib/oturum";

/** Giriş sayfasına neden düşüldüğü; `?oturum=` ile gelir. */
const NOTICES: Record<string, { text: string; tone: string }> = {
  bitti: {
    text: "Oturumunuz sona erdi; kaldığınız sayfaya dönmek için yeniden giriş yapın.",
    tone: "bg-warning-soft text-warning",
  },
  kapandi: { text: "Çıkış yaptınız. Oturumunuz sunucuda da kapatıldı.", tone: "bg-success-soft text-success" },
  yarim: {
    text: "Bu tarayıcıdan çıkış yapıldı, ama oturum sunucuda kapatılamadı; süresi dolunca kendiliğinden biter.",
    tone: "bg-warning-soft text-warning",
  },
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reason = searchParams.get("oturum");
  const notice = reason !== null && Object.hasOwn(NOTICES, reason) ? NOTICES[reason] : undefined;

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
    <KapiDuzeni baslik="Giriş yap">
        <p className="mb-6 text-muted">Kurum hesabınızla devam edin.</p>
        {notice !== undefined && error === null && (
          <p role="status" className={`mb-5 rounded-card p-4 text-sm ${notice.tone}`}>
            {notice.text}
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-4" aria-describedby={error !== null ? "giris-hatasi" : undefined}>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-semibold">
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
            <label htmlFor="password" className="text-sm font-semibold">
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
    </KapiDuzeni>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
