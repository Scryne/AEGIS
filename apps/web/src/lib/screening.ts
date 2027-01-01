// Tarama modülünün paylaşılan tipleri ve etiketleri (sunucu + istemci bileşenleri).
//
// Tipler backend'in OpenAPI sözleşmesini yansıtır. E1.3'te elle tutulur; üretilen
// istemci (@aegis/api-client) devreye girdiğinde buradan oraya taşınacaktır.

export type ScreeningStatus = "queued" | "running" | "completed" | "failed";
export type MatchDecision = "pending" | "confirmed" | "dismissed";
export type MatchBand = "auto_dismiss" | "review" | "auto_flag";

export interface MatchCandidate {
  id: string;
  subject_key: string;
  subject_name: string;
  subject_role: string;
  external_id: string;
  caption: string;
  schema_type: string;
  score: number;
  band: MatchBand;
  decision: MatchDecision;
  decided_automatically: boolean;
  flagged: boolean;
  datasets: string[];
  topics: string[];
  countries: string[];
  features: Record<string, number>;
  properties: Record<string, string[]>;
  source_url: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  /** Doluysa karar bu koşuda verilmedi; önceki insan kararı taşındı (ADR-0020). */
  carried_from_id: string | null;
}

export interface ScreeningSummary {
  total: number;
  pending: number;
  confirmed: number;
  dismissed: number;
  flagged: number;
  flagged_pending: number;
  sanction_hits: number;
  pep_hits: number;
}

export interface SubjectSnapshot {
  key: string;
  name: string;
  normalized: string;
  ascii: string;
  stripped: string[];
  type: string;
  role: string;
  country: string | null;
  identifiers: Record<string, string>;
  /** Öznenin kütükteki kaydı; kayda bağlı olmayan öznede yoktur. */
  entity_id?: string | null;
  /** Öznenin bu koşudaki sonucu; koşu bitmeden (ve eski kayıtlarda) yoktur. */
  outcome?: "ok" | "failed" | "truncated";
  outcome_reason?: string | null;
}

export interface Screening {
  id: string;
  status: ScreeningStatus;
  subject_name: string;
  subject_normalized: string;
  subject_type: string;
  subject_country: string | null;
  subjects: SubjectSnapshot[];
  dataset: string;
  dataset_versions: Record<string, { version: string | null; last_export_at: string | null }>;
  algorithm: string;
  thresholds: Record<string, number>;
  candidate_count: number;
  duration_ms: number | null;
  error: string | null;
  entity_id: string | null;
  created_at: string;
  completed_at: string | null;
  summary: ScreeningSummary;
}

export interface ScreeningDetail extends Screening {
  candidates: MatchCandidate[];
}

export interface ScreeningList {
  total: number;
  items: Screening[];
}

/** Panel sayaçları: sayfa sınırına takılmaz, yerini yenisine bırakan koşuyu saymaz. */
export interface ScreeningOverview {
  total: number;
  failed: number;
  pending: number;
  confirmed: number;
  queue_total: number;
}

export type EntityState = "confirmed" | "pending" | "no_result" | "unscreened" | "dismissed" | "clear";

/** Panel grafikleri: gün gün tarama ve varlıkların son sonuca göre dağılımı. */
export interface ScreeningActivity {
  daily: { day: string; total: number; failed: number }[];
  entities: Record<"total" | EntityState, number>;
}

export interface DatasetState {
  name: string;
  title: string | null;
  version: string | null;
  last_export_at: string | null;
  entity_count: number | null;
  checked_at: string;
  age_hours: number | null;
  stale: boolean;
}

export interface DatasetFreshness {
  staleness_threshold_hours: number;
  any_stale: boolean;
  datasets: DatasetState[];
}

export const STATUS_LABELS: Record<ScreeningStatus, string> = {
  queued: "Kuyrukta",
  running: "Çalışıyor",
  completed: "Tamamlandı",
  failed: "Başarısız",
};

export const DECISION_LABELS: Record<MatchDecision, string> = {
  pending: "İnceleme bekliyor",
  confirmed: "Onaylandı",
  dismissed: "Elendi",
};

export const BAND_LABELS: Record<MatchBand, string> = {
  auto_dismiss: "Eşik altı",
  review: "İnceleme bandı",
  auto_flag: "Yüksek skor",
};

export const ROLE_LABELS: Record<string, string> = {
  self: "Taranan şirket",
  officer: "Yönetici",
  ubo: "Gerçek faydalanıcı",
  shareholder: "Ortak",
};

/** Öznenin taramadaki rolü; ana özne gerçek kişi olabilir. */
export function roleLabel(role: string, isPerson: boolean): string {
  if (role === "self" && isPerson) return "Taranan kişi";
  return ROLE_LABELS[role] ?? role;
}

/** FtM şema türünün Türkçesi (yente adayı ve taranan özne). */
export const SCHEMA_LABELS: Record<string, string> = {
  Company: "Şirket",
  Organization: "Kuruluş",
  LegalEntity: "Tüzel kişi",
  Person: "Kişi",
  Vessel: "Gemi",
  Airplane: "Uçak",
  PublicBody: "Kamu kurumu",
};

export function schemaLabel(schema: string): string {
  return SCHEMA_LABELS[schema] ?? schema;
}

/**
 * Eşleşme motorunun (yente logic-v1) skor özelliklerinin denetçi okuyabilir adı. Negatif
 * ağırlıklı olanlar (uyuşmazlıklar) skoru düşürür. Bilinmeyen özellik kod adıyla görünür.
 */
const FEATURE_LABELS: Record<string, string> = {
  name_literal_match: "Ad birebir aynı",
  name_fuzzy_similarity: "Ad benzerliği",
  person_name_jaro_winkler: "Kişi adı benzerliği",
  person_name_phonetic_match: "Kişi adı sesçe eş",
  name_fingerprint_levenshtein: "Ad parmak izi benzerliği",
  name_metaphone_match: "Ad sesçe eş (metaphone)",
  name_soundex_match: "Ad sesçe eş (soundex)",
  jaro_name_parts: "Ad parçaları benzerliği",
  soundex_name_parts: "Ad parçaları sesçe eş",
  weak_alias_match: "Zayıf takma ad eşleşmesi",
  address_entity_match: "Adres eşleşmesi",
  identifier_match: "Kimlik numarası eşleşmesi",
  lei_code_match: "LEI kodu eşleşmesi",
  bic_code_match: "BIC kodu eşleşmesi",
  isin_security_match: "ISIN eşleşmesi",
  vessel_imo_mmsi_match: "IMO/MMSI eşleşmesi",
  crypto_wallet_address: "Kripto cüzdan eşleşmesi",
  country_mismatch: "Ülke uyuşmuyor",
  nationality_mismatch: "Uyruk uyuşmuyor",
  position_country_mismatch: "Görev ülkesi uyuşmuyor",
  last_name_mismatch: "Soyadı uyuşmuyor",
  dob_year_disjoint: "Doğum yılı farklı",
  dob_day_disjoint: "Doğum günü farklı",
  gender_mismatch: "Cinsiyet uyuşmuyor",
  orgid_disjoint: "Şirket sicil no farklı",
  numbers_mismatch: "Addaki sayılar farklı",
};

export function featureLabel(feature: string): string {
  return FEATURE_LABELS[feature] ?? feature.replaceAll("_", " ");
}

/** Skor ve ağırlıkları Türkçe ondalıkla, iki basamak yazar (denetçi karşılaştırması için sabit). */
export function formatScore(value: number): string {
  return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * FtM konu etiketleri (OpenSanctions). "Yaptırım" ve "PEP" sayımı sunucudaki
 * `screening/topics.py` ile aynı ayrımı izler: `asset.frozen` yaptırımdır, `role.rca` ve
 * `poi` PEP değildir.
 */
const TOPIC_LABELS: Record<string, string> = {
  sanction: "Yaptırım",
  "sanction.linked": "Yaptırımlıyla bağlantılı",
  "sanction.counter": "Karşı yaptırım",
  "asset.frozen": "Malvarlığı dondurma",
  "role.rca": "PEP yakını ya da ilişkilisi",
  "role.oligarch": "Oligark",
  poi: "İlgili kişi",
  debarment: "İhaleden men",
  wanted: "Aranan",
  "corp.disqual": "Yöneticilikten men",
  "export.control": "İhracat kontrolü",
  "export.risk": "İhracat riski",
  "reg.action": "Düzenleyici yaptırımı",
  "reg.warn": "Düzenleyici uyarısı",
};

/** FtM konu etiketlerini okunur Türkçeye çevirir (bilinmeyen etiket olduğu gibi kalır). */
export function topicLabel(topic: string): string {
  const exact = TOPIC_LABELS[topic];
  if (exact !== undefined) return exact;
  if (topic.startsWith("sanction")) return "Yaptırım";
  if (topic.startsWith("role.pep")) return "Siyasi nüfuz (PEP)";
  if (topic.startsWith("crime")) return "Suç kaydı";
  return topic;
}

/** Koşu yarıda mı kaldı: bazı özneler tarandı, bazıları taranamadı. */
export function isPartial(screening: Pick<Screening, "status" | "subjects">): boolean {
  return screening.status === "failed" && screening.subjects.some((s) => s.outcome === "ok" || s.outcome === "truncated");
}

/**
 * Bir taramanın kullanıcıya gösterilecek risk başlığı.
 *
 * `failed` durumu ASLA "temiz" sayılmaz: motor erişilemediğinde aday bulunmaması,
 * yaptırım olmadığı anlamına gelmez — bu ayrım ürünün en kritik mesajıdır.
 */
export function riskHeadline(screening: Pick<Screening, "status" | "subjects" | "summary">): {
  tone: "danger" | "warning" | "success" | "neutral";
  text: string;
} {
  const { summary } = screening;
  if (screening.status === "failed") {
    if (!isPartial(screening)) return { tone: "danger", text: "Tarama yapılamadı — sonuç YOK (temiz değil)" };
    const found =
      summary.confirmed > 0
        ? "onaylanmış eşleşme var"
        : summary.pending > 0
          ? `${summary.pending} eşleşme inceleme bekliyor`
          : "taranamayan özneler için sonuç YOK (temiz değil)";
    return { tone: "danger", text: `Tarama yarım kaldı — ${found}` };
  }
  if (screening.status === "queued" || screening.status === "running") {
    return { tone: "neutral", text: "Tarama sürüyor — sonuç henüz yok" };
  }
  if (summary.confirmed > 0) {
    return {
      tone: "danger",
      text:
        summary.pending > 0
          ? `Onaylanmış eşleşme var; ${summary.pending} eşleşme daha inceleme bekliyor`
          : "Onaylanmış eşleşme var",
    };
  }
  // Elenmiş/onaylanmış yüksek skorlu aday artık "acil" değildir: yalnız bekleyenler.
  if (summary.flagged_pending > 0) {
    return { tone: "danger", text: "Yüksek skorlu eşleşme — acil inceleme" };
  }
  if (summary.pending > 0) {
    return { tone: "warning", text: `${summary.pending} eşleşme inceleme bekliyor` };
  }
  if (screening.subjects.some((s) => s.outcome === "truncated")) {
    return { tone: "warning", text: "Aday listesi kesildi — tamamı görülmeden temiz sayılmaz" };
  }
  if (summary.total > 0) {
    return { tone: "success", text: "Tüm adaylar gerekçesiyle elendi" };
  }
  return { tone: "success", text: "Eşik üstü eşleşme bulunamadı" };
}

const MASAK_DATASET = "masak_dondurma";

/** Liste tazeliğindeki sorunlar, birer cümle. Boş dizi = bütün listeler güncel. */
export function freshnessIssues(freshness: DatasetFreshness | null): string[] {
  if (freshness === null) return ["Listelerin durumu okunamadı; ne kadar güncel oldukları bilinmiyor."];
  if (freshness.datasets.length === 0) return ["Liste senkronu henüz çalışmadı."];
  const issues: string[] = [];
  const title = (d: DatasetState) => d.title ?? d.name;
  const old = freshness.datasets.filter((d) => d.stale && d.age_hours !== null);
  if (old.length > 0) {
    const names = old.map((d) => `${title(d)} (${Math.floor(d.age_hours ?? 0)} saat)`).join(", ");
    issues.push(`${freshness.staleness_threshold_hours} saatten eski: ${names}.`);
  }
  // MASAK satırı liste hiç yüklenmese de yazılır (kayıt sayısı boş): "tarihi bilinmiyor" değil, yok.
  const masakLoaded = freshness.datasets.some((d) => d.name === MASAK_DATASET && (d.entity_count ?? 0) > 0);
  const unknown = freshness.datasets.filter((d) => d.age_hours === null && (d.name !== MASAK_DATASET || masakLoaded));
  if (unknown.length > 0) issues.push(`Yüklenme tarihi bilinmiyor: ${unknown.map(title).join(", ")}.`);
  if (!masakLoaded) {
    issues.push("MASAK malvarlığı dondurma listesi yüklü değil; taramalar bu listeyi kapsamıyor.");
  }
  if (issues.length === 0 && freshness.any_stale) issues.push("Bazı listeler güncel değil.");
  return issues;
}

export const TONE_CLASSES: Record<string, string> = {
  danger: "chip-danger",
  warning: "chip-warning",
  success: "chip-success",
  neutral: "chip-neutral",
};

/** Eşik adlarının denetçi okuyabilir karşılığı (bkz. aegis_core.screening.thresholds). */
const THRESHOLD_LABELS: Record<string, string> = {
  candidate_cutoff: "aday eşiği",
  auto_dismiss_below: "otomatik eleme altı",
  auto_flag_at: "acil işaret",
};

/** Koşu eşiklerini "aday eşiği 0,50 · otomatik eleme altı 0,65 · acil işaret 0,85" biçiminde yazar. */
export function formatThresholds(thresholds: Record<string, number>): string {
  const order = ["candidate_cutoff", "auto_dismiss_below", "auto_flag_at"];
  const keys = [
    ...order.filter((key) => key in thresholds),
    ...Object.keys(thresholds).filter((key) => !order.includes(key)),
  ];
  return keys
    .map(
      (key) =>
        `${THRESHOLD_LABELS[key] ?? key} ${thresholds[key].toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
    )
    .join(" · ");
}
