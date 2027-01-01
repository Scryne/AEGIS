// Entegrasyonlar (E3.4): kendi sisteminizi AEGIS'e bağlamak için API anahtarları ve webhook'lar.
// Anahtarı yalnız sahip açar/iptal eder; webhook'u sahip ve uyum görevlisi yönetir; denetçi okur.

import { Baslik } from "@/components/baslik";
import { ApiKeyCreate, ApiKeyRevoke, Redeliver, WebhookActions, WebhookCreate } from "@/components/integration-controls";
import { LoadFailed } from "@/components/notices";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { formatDateTime } from "@/lib/tarih";

export const metadata = { title: "Entegrasyonlar" };

export const dynamic = "force-dynamic";

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  role: "analyst" | "auditor";
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

interface Webhook {
  id: string;
  url: string;
  description: string | null;
  events: string[];
  active: boolean;
  created_at: string;
}

interface Delivery {
  id: string;
  event: string;
  status: "pending" | "delivered" | "dead" | "skipped";
  attempts: number;
  next_attempt_at: string | null;
  last_status_code: number | null;
  last_error: string | null;
  delivered_at: string | null;
  created_at: string;
}

const ROLE = { analyst: "Analist", auditor: "Denetçi" } as const;
const DELIVERY = {
  pending: { label: "Bekliyor", tone: "chip-neutral" },
  delivered: { label: "Teslim edildi", tone: "chip-success" },
  dead: { label: "Teslim edilemedi", tone: "chip-danger" },
  skipped: { label: "Atlandı", tone: "chip-neutral" },
} as const;

export default async function IntegrationsPage() {
  const user = await getCurrentUser();
  const isOwner = user.role === "owner";
  const canManageHooks = isOwner || user.role === "compliance_officer";
  const canRead = canManageHooks || user.role === "auditor";

  if (!canRead) {
    return (
      <div className="page">
        <Baslik baslik="Entegrasyonlar" aciklama="Bu sayfa sahip, uyum görevlisi ve denetçiye açıktır." />
      </div>
    );
  }

  const [keys, hooks, catalog] = await Promise.all([
    serverJson<ApiKey[]>("/api-keys"),
    serverJson<Webhook[]>("/webhooks"),
    serverJson<{ events: string[] }>("/webhooks/events"),
  ]);
  const logs = await Promise.all(
    (hooks ?? []).map((h) => serverJson<Delivery[]>(`/webhooks/${h.id}/deliveries?limit=10`)),
  );

  return (
    <div className="page">
      <Baslik
        baslik="Entegrasyonlar"
        aciklama="Kendi sisteminizden tarama başlatmak için API anahtarı, sonuçları beklemeden almak için webhook kullanın. Olaylar kişisel veri taşımaz; ayrıntıyı API'den kimlikle çekersiniz. Kurulum adımları ve imza doğrulama örnekleri API belgesindedir (docs/api)."
      />

      <section aria-labelledby="anahtar-baslik" className="space-y-4 panel p-5 md:p-6">
        <div>
          <h2 id="anahtar-baslik" className="section-title">
            API anahtarları
          </h2>
          <p className="mt-1 text-sm text-muted">
            Anahtar, seçilen rolün yetkisiyle çalışır. Eşleşme onayı ve vaka kararı anahtarla verilemez.
            Dakikada 120 istek.
          </p>
        </div>
        {isOwner && <ApiKeyCreate />}
        {keys === null ? (
          <p role="alert" className="text-sm text-danger">Anahtarlar yüklenemedi.</p>
        ) : keys.length === 0 ? (
          <p className="text-sm text-muted">Henüz anahtar yok.</p>
        ) : (
          <ul className="rows">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className={`font-semibold break-words ${k.revoked_at ? "text-muted line-through" : "text-fg"}`}>
                    {k.name}
                  </p>
                  <p className="text-sm text-muted">
                    <span className="font-mono">aeg_{k.prefix}_…</span> · {ROLE[k.role]} · açıldı {formatDateTime(k.created_at)} ·
                    son kullanım {formatDateTime(k.last_used_at)}
                    {k.expires_at && ` · bitiş ${formatDateTime(k.expires_at)}`}
                    {k.revoked_at && ` · iptal ${formatDateTime(k.revoked_at)}`}
                  </p>
                </div>
                {isOwner && !k.revoked_at && <ApiKeyRevoke keyId={k.id} name={k.name} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="webhook-baslik" className="space-y-4 panel p-5 md:p-6">
        <div>
          <h2 id="webhook-baslik" className="section-title">
            Webhook&apos;lar
          </h2>
          <p className="mt-1 text-sm text-muted">
            Her istek HMAC-SHA256 ile imzalanır (X-Aegis-Signature). Başarısız teslim 30 sn, 2 dk, 10 dk, 1 sa ve
            6 sa sonra yeniden denenir. İç ağ adreslerine gönderim yapılmaz.
          </p>
        </div>
        {canManageHooks && (catalog !== null ? <WebhookCreate events={catalog.events} /> : <LoadFailed what="Olay listesi" />)}
        {hooks === null ? (
          <p role="alert" className="text-sm text-danger">Webhook&apos;lar yüklenemedi.</p>
        ) : hooks.length === 0 ? (
          <p className="text-sm text-muted">Henüz webhook yok.</p>
        ) : (
          <ul className="space-y-4">
            {hooks.map((h, i) => (
              <li key={h.id} className="space-y-4 rounded-card bg-subtle p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold break-all">{h.url}</p>
                    <p className="mt-1 text-sm text-muted">
                      {h.active ? "Etkin" : "Durduruldu"} · {h.events.join(", ")}
                    </p>
                  </div>
                  {canManageHooks && <WebhookActions id={h.id} active={h.active} />}
                </div>
                <div tabIndex={0} role="region" aria-label="Son teslimler" className="relative overflow-x-auto">
                  <table className="data-table min-w-[34rem]">
                    <caption className="sr-only">Son teslimler</caption>
                    <thead>
                      <tr>
                        <th scope="col">Olay</th>
                        <th scope="col">Durum</th>
                        <th scope="col">Deneme</th>
                        <th scope="col">Son yanıt</th>
                        <th scope="col">Zaman</th>
                        <th scope="col">
                          <span className="sr-only">Eylem</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs[i] === null ? (
                        <tr>
                          <td colSpan={6} className="py-2">
                            <LoadFailed what="Teslim kayıtları" />
                          </td>
                        </tr>
                      ) : (logs[i] ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-2 text-muted">
                            Henüz teslim yok.
                          </td>
                        </tr>
                      ) : (
                        (logs[i] ?? []).map((d) => (
                          <tr key={d.id}>
                            <td>{d.event}</td>
                            <td>
                              <span className={`chip ${DELIVERY[d.status].tone}`}>
                                {DELIVERY[d.status].label}
                              </span>
                            </td>
                            <td>{d.attempts}</td>
                            <td className="text-muted">
                              {d.last_status_code ?? "—"}
                              {d.last_error && ` · ${d.last_error}`}
                            </td>
                            <td className="text-muted">
                              {d.status === "pending" && d.next_attempt_at
                                ? `sonraki ${formatDateTime(d.next_attempt_at)}`
                                : formatDateTime(d.delivered_at ?? d.created_at)}
                            </td>
                            <td>
                              {canManageHooks && (d.status === "dead" || d.status === "skipped") && (
                                <Redeliver deliveryId={d.id} />
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
