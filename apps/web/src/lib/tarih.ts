// Tarih yazımı tek yerde: sunucu UTC'de, tarayıcı başka dilimde çalışsa da ekrandaki saat
// Türkiye saatidir. Kayıt saati denetimde karşılaştırılır; sayfadan sayfaya kaymamalı.

const TZ = "Europe/Istanbul";

export function formatDateTime(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString("tr-TR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }) : "—";
}

/** Saniyeli tam yazım (denetim izi, tarama kaydı). */
export function formatTimestamp(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString("tr-TR", { timeZone: TZ }) : "—";
}

/** An değeri için yalnız gün. */
export function formatDay(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString("tr-TR", { timeZone: TZ }) : "—";
}

/** Saati olmayan `YYYY-MM-DD` değeri (doğum, kuruluş): dilim dönüşümü yapılmaz, gün kaymaz. */
export function formatDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

/** Bir anın Türkiye'deki günü, `<input type="date">` biçiminde. */
export function dateInputValue(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString("sv-SE", { timeZone: TZ }) : "";
}
