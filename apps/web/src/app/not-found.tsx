import { Doku } from "@/components/doku";
import { Wordmark } from "@/components/nav-links";
import Link from "next/link";

export const metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh p-3">
      <div className="panel relative isolate flex flex-col justify-between gap-16 overflow-hidden bg-night p-5 text-white md:p-10">
        <Doku />
        <Wordmark inverse />
        <div>
          <h1 className="display text-5xl text-balance md:text-7xl">Sayfa bulunamadı</h1>
          <p className="mt-4 max-w-prose text-lg text-night-muted">
            Bağlantı eskimiş ya da kayıt kaldırılmış olabilir. Panelden devam edebilirsiniz.
          </p>
          <Link href="/dashboard" className="btn-primary mt-8">
            Panele dön
          </Link>
        </div>
      </div>
    </main>
  );
}
