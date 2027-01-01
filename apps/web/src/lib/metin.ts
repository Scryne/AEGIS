// Küçük metin yardımcıları (Türkçe kurallarıyla).

/** Şirket türü ekleri; baş harfe girerse bütün anonim şirketler "Ş" ile biter. */
const COMPANY_SUFFIX = /(?:\s+(?:a\.?\s?ş\.?|ltd\.?|şti\.?|limited|anonim|şirketi))+$/i;

/** Ad soyaddan, unvandan ya da e-postadan en çok iki baş harf. */
export function initials(name: string): string {
  const words = name.split("@")[0].replace(COMPANY_SUFFIX, "").split(/[\s._-]+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((w) => [...w][0].toLocaleUpperCase("tr-TR")).join("") || "?";
}

/** "şu kadar süredir": bekleme süresi bakışta okunsun diye tek birimle yazılır. */
export function elapsed(since: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dakika`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} saat`;
  return `${Math.floor(hours / 24)} gün`;
}
