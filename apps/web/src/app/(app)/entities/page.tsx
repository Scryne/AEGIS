// Varlıklar — kütük listesi, arama ve yeni kayıt.

import Link from "next/link";

import { EntityForm } from "@/components/entity-form";
import { LoadFailed, Pager, parseOffset } from "@/components/notices";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import type { Discrepancy, EntityList } from "@/lib/entities";

export const metadata = { title: "Varlıklar" };

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function EntitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; offset?: string }>;
}) {
  const { q, offset: rawOffset } = await searchParams;
  const user = await getCurrentUser();
  const query = q?.trim() ?? "";
  const offset = parseOffset(rawOffset);
  const listQuery = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (query) listQuery.set("q", query);
  const hrefFor = (next: number) => {
    const target = new URLSearchParams();
    if (query) target.set("q", query);
    if (next > 0) target.set("offset", String(next));
    return target.size > 0 ? `/entities?${target}` : "/entities";
  };
  const [list, discrepancies] = await Promise.all([
    serverJson<EntityList>(`/entities?${listQuery}`),
    serverJson<Discrepancy[]>("/entities/discrepancies?open_only=true"),
  ]);
  const canWrite = user.role !== "auditor";
  const openDiscrepancies = discrepancies ?? [];
  // Tek bağlantı ilk dosyayı açar; kaç dosya etkilendiği de söylenir.
  const affected = new Set(openDiscrepancies.map((d) => d.entity_id)).size;

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="page-title">Varlıklar</h1>
        <p className="text-sm text-muted">
          Şirket ve kişi kayıtları; belgeler, bağlar ve kaynak referansları.
        </p>
      </div>

      {/* Açık tutarsızlık, dosyanın "hazır" görünmesini engelleyen bir bulgudur —
          listeden önce gösterilir. */}
      {openDiscrepancies.length > 0 && (
        <Link
          href={`/entities/${openDiscrepancies[0].entity_id}`}
          className="block rounded-card border border-warning/40 bg-warning-soft p-4 text-sm text-warning"
        >
          <strong className="font-semibold">
            {openDiscrepancies.length} açık tutarsızlık var.
          </strong>{" "}
          Beyan ile belge/kütük verisi çelişen {affected} dosya inceleme bekliyor; ilkini açın.
        </Link>
      )}
      {discrepancies === null && <LoadFailed what="Açık tutarsızlıklar" />}

      <section className="panel p-5">
        <form method="get" role="search" className="flex gap-2">
          <input
            type="search"
            name="q"
            aria-label="Unvan ya da ad ile ara"
            defaultValue={query}
            placeholder="Unvan ya da ad ile ara…"
            className="flex-1 field w-auto"
          />
          <button
            type="submit"
            className="rounded-md border border-border px-3 py-2 text-sm text-fg"
          >
            Ara
          </button>
        </form>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {canWrite && (
        <section className="panel p-5">
          <h2 className="mb-4 eyebrow">
            Yeni kayıt
          </h2>
          <EntityForm />
        </section>
      )}

      <section className="panel p-5">
        <h2 className="mb-3 eyebrow">
          Kayıtlı varlıklar {list !== null && `(${list.total})`}
        </h2>
        {list === null ? (
          <LoadFailed what="Varlıklar" />
        ) : list.items.length === 0 ? (
          <p className="text-sm text-muted">
            {query ? "Aramanıza uyan kayıt yok." : "Henüz kayıt yok."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {list.items.map((entity) => (
              <li key={entity.id} className="py-3">
                <Link href={`/entities/${entity.id}`} className="block hover:opacity-80">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-fg">{entity.name}</div>
                      <div className="mt-0.5 font-mono text-xs text-muted">
                        {entity.national_id_unreadable
                          ? "kimlik numarası bu anahtarla okunamıyor"
                          : (entity.tax_number ?? entity.national_id_masked ?? "tanımlayıcı yok")}
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-border px-2 py-0.5 text-xs text-muted">
                      {entity.schema_type === "Person" ? "Gerçek kişi" : "Tüzel kişi"}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {list !== null && (
          <Pager offset={offset} shown={list.items.length} total={list.total} pageSize={PAGE_SIZE} hrefFor={hrefFor} />
        )}
      </section>
      </div>
    </div>
  );
}
