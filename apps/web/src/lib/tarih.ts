// Tarih yazımı tek yerde: sunucu UTC'de, tarayıcı başka dilimde çalışsa da ekrandaki saat
// Türkiye saatidir. Kayıt saati denetimde karşılaştırılır; sayfadan sayfaya kaymamalı.
//
// Metin parçalardan kurulur: hazır "tr-TR" biçimi ICU sürümüne göre değişir (1.01 / 01.01) ve
// sunucu ile tarayıcı ayrı metin üretir.

const FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Istanbul",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

type Part = "year" | "month" | "day" | "hour" | "minute" | "second";

function write(value: string | null | undefined, empty: string, template: (part: Record<Part, string>) => string): string {
  if (!value) return empty;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return empty;
  const parts = Object.fromEntries(FORMAT.formatToParts(date).map((p) => [p.type, p.value]));
  return template(parts as Record<Part, string>);
}

export function formatDateTime(value: string | null | undefined): string {
  return write(value, "—", (p) => `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`);
}

/** Saniyeli tam yazım (denetim izi, tarama kaydı). */
export function formatTimestamp(value: string | null | undefined): string {
  return write(value, "—", (p) => `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}:${p.second}`);
}

/** An değeri için yalnız gün. */
export function formatDay(value: string | null | undefined): string {
  return write(value, "—", (p) => `${p.day}.${p.month}.${p.year}`);
}

/** Saati olmayan `YYYY-MM-DD` değeri (doğum, kuruluş): dilim dönüşümü yapılmaz, gün kaymaz. */
export function formatDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

/** Bir anın Türkiye'deki günü, `<input type="date">` biçiminde. */
export function dateInputValue(value: string | null | undefined): string {
  return write(value, "", (p) => `${p.year}-${p.month}-${p.day}`);
}
