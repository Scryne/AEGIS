// Varlıklar — kütük listesi, arama ve yeni kayıt.

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Baslik } from "@/components/baslik";
import { EntityForm } from "@/components/entity-form";
import { LoadFailed, Pager, parseOffset } from "@/components/notices";
import { serverJson } from "@/lib/server/backend";
import { getCurrentUser } from "@/lib/server/user";
import { initials } from "@/lib/metin";
import { countryName } from "@/lib/ulkeler";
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
  const first = openDiscrepancies[0];
  // Tek bağlantı ilk dosyayı açar; kaç dosya etkilendiği de söylenir.
  const affected = new Set(openDiscrepancies.map((d) => d.entity_id)).size;

  const n = (value: number | undefined) => (value === undefined ? "—" : value.toLocaleString("tr-TR"));

  return (
    <div className="page">
      <Baslik
        baslik="Varlıklar"
        aciklama="Şirket ve kişi kayıtları; belgeler, bağlar ve kaynak referansları."
        sayilar={[
          { deger: n(list?.total), etiket: query ? `“${query}” aramasına uyan kayıt` : "kayıt" },
          { deger: n(discrepancies?.length), etiket: "açık tutarsızlık", href: first ? `/entities/${first.entity_id}` : undefined },
          { deger: n(discrepancies === null ? undefined : affected), etiket: "tutarsızlığı olan dosya" },
        ]}
      />

      {/* Açık tutarsızlık, dosyanın "hazır" görünmesini engelleyen bir bulgudur; listeden önce gösterilir. */}
      {first && (
        <Link href={`/entities/${first.entity_id}`} className="panel flex items-center justify-between gap-4 bg-warning-soft p-5 text-warning">
          <span>
            <strong className="font-semibold">{openDiscrepancies.length} açık tutarsızlık var.</strong> Beyan ile belge/kütük
            verisi çelişen {affected} dosya inceleme bekliyor; ilkini açın.
          </span>
          <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
        </Link>
      )}
      {discrepancies === null && <LoadFailed what="Açık tutarsızlıklar" />}

      <div className="deck">
        <section className={`panel p-5 md:p-6 ${canWrite ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12"}`} aria-labelledby="liste-baslik">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="liste-baslik" className="section-title shrink-0">
              Kayıtlı varlıklar
            </h2>
            <form method="get" role="search" aria-label="Varlıklarda ara" className="flex w-full gap-2 sm:max-w-sm">
              <input
                type="search"
                name="q"
                aria-label="Unvan ya da ad ile ara"
                defaultValue={query}
                placeholder="Unvan ya da ad ile ara…"
                className="field min-w-0"
              />
              <button type="submit" className="btn-quiet">
                Ara
              </button>
            </form>
          </div>
          {list === null ? (
            <LoadFailed what="Varlıklar" />
          ) : list.items.length === 0 ? (
            <p className="py-6 text-sm text-muted">
              {query ? "Aramanıza uyan kayıt yok." : offset > 0 ? "Bu sayfada kayıt yok." : "Henüz kayıt yok."}
              {query && (
                <>
                  {" "}
                  <Link href="/entities" className="link">
                    Aramayı temizle
                  </Link>
                </>
              )}
            </p>
          ) : (
            <ul className="rows">
              {list.items.map((entity) => (
                <li key={entity.id}>
                  <Link href={`/entities/${entity.id}`} className="row-link -mx-3 flex items-center gap-3.5 px-3 py-3">
                    <span
                      aria-hidden="true"
                      className={`grid size-10 shrink-0 place-items-center bg-subtle text-sm font-semibold ${entity.schema_type === "Person" ? "rounded-full" : "rounded-md"}`}
                    >
                      {initials(entity.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold break-words">{entity.name}</span>
                      <span className="block text-sm text-muted">
                        {entity.national_id_unreadable
                          ? "kimlik numarası bu anahtarla okunamıyor"
                          : (entity.tax_number ?? entity.national_id_masked ?? "tanımlayıcı yok")}
                        {countryName(entity.country) && ` · ${countryName(entity.country)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row">
                      {entity.status === "merged" && <span className="chip chip-warning">Birleştirildi</span>}
                      {entity.monitored && <span className="chip chip-neutral max-sm:hidden">İzlemede</span>}
                      <span className="chip chip-neutral">{entity.schema_type === "Person" ? "Kişi" : "Şirket"}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {list !== null && (
            <Pager offset={offset} shown={list.items.length} total={list.total} pageSize={PAGE_SIZE} hrefFor={hrefFor} />
          )}
        </section>

        {canWrite && (
          <section className="panel p-5 md:p-6 lg:col-span-5 xl:col-span-4" aria-labelledby="yeni-baslik">
            <h2 id="yeni-baslik" className="section-title mb-4">
              Yeni kayıt
            </h2>
            <EntityForm />
          </section>
        )}
      </div>
    </div>
  );
}
