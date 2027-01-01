// Eşleşme karşılaştırması: müşteri kaydı ile listedeki kayıt alan alan yan yana konur.
//
// Karşılaştırma KARAR DEĞİLDİR; motorun puanını da değiştirmez. Listede olmayan bilgi "farklı"
// değil "bilinmiyor" sayılır ve her satır, alanın motor puanına etkisini ayrıca söyler.

import type { Entity } from "./entities.ts";
import type { MatchCandidate, SubjectSnapshot } from "./screening.ts";
import { formatScore } from "./screening.ts";
import { formatDateOnly } from "./tarih.ts";
import { countryName } from "./ulkeler.ts";

export type FieldState = "same" | "similar" | "different" | "unknown";

export const FIELD_STATE_LABELS: Record<FieldState, string> = {
  same: "Aynı",
  similar: "Benzer",
  different: "Farklı",
  unknown: "Bilinmiyor",
};

export interface ComparedField {
  key: string;
  label: string;
  ours: string | null;
  theirs: string | null;
  state: FieldState;
  /** Kütük kaydı okunamadı: `ours` boşsa bilgi yok demek değildir. */
  unread?: boolean;
  /** Alanın motor puanındaki ağırlığı; ilgili özellik yoksa `null`. */
  effect: number | null;
}

/** Türkçe harfleri ve noktalamayı düşürüp karşılaştırılabilir sözcüklere böler. */
export function foldWords(text: string): string[] {
  return text
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const fold = (text: string) => foldWords(text).join("");

export interface AlignedWord {
  ours: string | null;
  theirs: string | null;
  state: "same" | "similar" | "missing";
}

/** İki adın sözcüklerini sırayı bozmadan hizalar (en uzun ortak alt dizi, yakın sözcük yarım puan). */
export function alignNames(ours: string, theirs: string): AlignedWord[] {
  const a = ours.split(/\s+/).filter(Boolean);
  const b = theirs.split(/\s+/).filter(Boolean);
  const weight = (x: string, y: string) => {
    const p = fold(x);
    const q = fold(y);
    if (p === "" || q === "") return 0;
    if (p === q) return 2;
    const short = Math.min(p.length, q.length);
    return short > 2 && (p.startsWith(q) || q.startsWith(p)) ? 1 : 0;
  };
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      const w = weight(a[i], b[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], w > 0 ? best[i + 1][j + 1] + w : 0);
    }
  const out: AlignedWord[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const w = i < a.length && j < b.length ? weight(a[i], b[j]) : 0;
    if (w > 0 && best[i][j] === best[i + 1][j + 1] + w) {
      out.push({ ours: a[i++], theirs: b[j++], state: w === 2 ? "same" : "similar" });
    } else if (j >= b.length || (i < a.length && best[i + 1][j] >= best[i][j + 1])) {
      out.push({ ours: a[i++], theirs: null, state: "missing" });
    } else {
      out.push({ ours: null, theirs: b[j++], state: "missing" });
    }
  }
  return out;
}

const first = (props: Record<string, string[]>, ...keys: string[]): string | null => {
  for (const key of keys) {
    const value = props[key]?.find(Boolean);
    if (value) return value;
  }
  return null;
};

const effectOf = (features: Record<string, number>, names: string[]): number | null => {
  const hits = names.filter((n) => (features[n] ?? 0) !== 0);
  return hits.length > 0 ? hits.reduce((sum, n) => sum + features[n], 0) : null;
};

function compareDates(ours: string | null, theirs: string | null): FieldState {
  if (!ours || !theirs) return "unknown";
  if (ours === theirs) return "same";
  // Listeler çoğu zaman yalnız yıl ya da yıl-ay yazar: uyan kısım "benzer", tam eşitlik değil.
  return ours.startsWith(theirs) || theirs.startsWith(ours) ? "similar" : "different";
}

function compareAddress(ours: string | null, theirs: string | null): FieldState {
  if (!ours || !theirs) return "unknown";
  if (fold(ours) === fold(theirs)) return "same";
  const words = (text: string) => foldWords(text).filter((w) => w.length > 3);
  const own = new Set(words(ours));
  return words(theirs).some((w) => own.has(w)) ? "similar" : "different";
}

const digits = (text: string) => text.replace(/[^0-9a-z]/gi, "").toLowerCase();

/**
 * Ad dışındaki alanlar. `entity` kütük kaydıdır; yoksa yalnız taramaya girilen bilgi kullanılır.
 * `entityUnread`: kayıt var ama yüklenemedi; boş kalan alanlar "kayıtta yok" diye yazılmaz.
 */
export function compareFields(
  subject: SubjectSnapshot | undefined,
  entity: Entity | null,
  candidate: MatchCandidate,
  entityUnread = false,
): ComparedField[] {
  const props = candidate.properties;
  const features = candidate.features;
  const isPerson = subject?.type === "person";

  const ourCountry = (subject?.country ?? entity?.country ?? null)?.toLowerCase() ?? null;
  const theirCountries = [
    ...new Set([...candidate.countries, ...(props.country ?? []), ...(props.nationality ?? []), ...(props.jurisdiction ?? [])]),
  ].map((c) => c.toLowerCase());
  const fields: ComparedField[] = [
    {
      key: "country",
      label: isPerson ? "Ülke ya da uyruk" : "Ülke",
      ours: countryName(ourCountry),
      theirs: theirCountries.length > 0 ? theirCountries.map((c) => countryName(c) ?? c).join(", ") : null,
      state: !ourCountry || theirCountries.length === 0 ? "unknown" : theirCountries.includes(ourCountry) ? "same" : "different",
      effect: effectOf(features, ["country_mismatch", "nationality_mismatch", "position_country_mismatch"]),
    },
  ];

  const ourDate = (isPerson ? entity?.birth_date : entity?.incorporation_date) ?? null;
  const theirDate = isPerson ? first(props, "birthDate") : first(props, "incorporationDate");
  fields.push({
    key: "date",
    label: isPerson ? "Doğum tarihi" : "Kuruluş",
    ours: formatDateOnly(ourDate),
    theirs: formatDateOnly(theirDate),
    state: compareDates(ourDate, theirDate),
    effect: effectOf(features, ["dob_year_disjoint", "dob_day_disjoint"]),
  });

  const theirAddress = first(props, "address", "full", "birthPlace");
  fields.push({
    key: "address",
    label: "Adres",
    ours: entity?.address ?? null,
    theirs: theirAddress,
    state: compareAddress(entity?.address ?? null, theirAddress),
    effect: effectOf(features, ["address_entity_match"]),
  });

  const identifierEffect = effectOf(features, [
    "identifier_match",
    "lei_code_match",
    "bic_code_match",
    "isin_security_match",
    "orgid_disjoint",
  ]);
  const ourNumber = isPerson
    ? (entity?.national_id_masked ?? Object.values(subject?.identifiers ?? {})[0] ?? null)
    : (entity?.tax_number ?? Object.values(subject?.identifiers ?? {})[0] ?? null);
  const theirNumber = first(props, "taxNumber", "idNumber", "registrationNumber", "innCode", "leiCode", "passportNumber");
  const masked = ourNumber === null || ourNumber.includes("*");
  fields.push({
    key: "identifier",
    label: isPerson ? "Kimlik numarası" : "Vergi numarası",
    ours: ourNumber,
    theirs: theirNumber,
    state:
      (features.identifier_match ?? 0) > 0 || (features.lei_code_match ?? 0) > 0
        ? "same"
        : !theirNumber || masked
          ? "unknown"
          : digits(ourNumber) === digits(theirNumber)
            ? "same"
            : "different",
    effect: identifierEffect,
  });
  return entityUnread ? fields.map((f) => (f.ours === null ? { ...f, unread: true } : f)) : fields;
}

/** Bizim taraftaki değer; yokluk ile yüklenememe ayrı söylenir. */
export function ourValue(field: ComparedField): string {
  return field.ours ?? (field.unread ? "Yüklenemedi" : "Kayıtta yok");
}

/** Adayın ait olduğu kütük kaydı: ilgili kişinin kendi kaydı ya da taramanın ana kaydı. */
export function subjectEntityId(subject: SubjectSnapshot | undefined, screeningEntityId: string | null): string | null {
  return subject?.entity_id ?? (subject?.role === "self" ? screeningEntityId : null);
}

export function countStates(fields: ComparedField[], words: AlignedWord[]) {
  const name: FieldState = words.every((w) => w.state === "same")
    ? "same"
    : words.some((w) => w.state !== "missing")
      ? "similar"
      : "different";
  const states = [name, ...fields.map((f) => f.state)];
  return {
    name,
    matching: states.filter((s) => s === "same" || s === "similar").length,
    different: states.filter((s) => s === "different").length,
    unknown: states.filter((s) => s === "unknown").length,
  };
}

/** Satırın gerekçeye eklenen cümlesi. */
export function findingSentence(field: ComparedField): string {
  const ours = field.ours ?? (field.unread ? "okunamadı" : "yok");
  const theirs = field.theirs ?? "yok";
  return `${field.label}: kayıtta ${ours}, listede ${theirs} (${FIELD_STATE_LABELS[field.state].toLocaleLowerCase("tr-TR")}).`;
}

export function effectText(effect: number | null): string {
  if (effect === null) return "Puana etkisi yok";
  return `Puana ${effect > 0 ? "+" : ""}${formatScore(effect)}`;
}
