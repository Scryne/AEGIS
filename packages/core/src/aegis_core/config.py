"""Uygulama yapılandırması (12-factor): ayarlar ortam değişkenlerinden okunur."""

from __future__ import annotations

import base64
from enum import StrEnum
from functools import lru_cache
from typing import Annotated, Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

MIN_AUTH_SECRET_LENGTH = 32  # HS256 için RFC 7518 §3.2 önerisi
FIELD_ENCRYPTION_KEY_BYTES = 32  # AES-256 (bkz. security/encryption.py)


def _is_valid_field_encryption_key(value: str) -> bool:
    """32 baytlık (AES-256) base64 anahtar mı."""
    try:
        return len(base64.b64decode(value, validate=True)) == FIELD_ENCRYPTION_KEY_BYTES
    except ValueError:
        return False


class Environment(StrEnum):
    """Çalışma ortamları."""

    DEVELOPMENT = "development"
    STAGING = "staging"
    PRODUCTION = "production"


class Settings(BaseSettings):
    """Merkezî ayarlar. Alanlar env değişkenlerinden (case-insensitive) okunur."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Uygulama ─────────────────────────────────────────────────────────────
    project_name: str = "AEGIS"
    environment: Environment = Environment.DEVELOPMENT
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    # NoDecode: pydantic-settings'in env değerini JSON olarak çözmesini engeller;
    # ham string aşağıdaki validator'a gider (virgülle ayrılır).
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    # ── Veri katmanı ─────────────────────────────────────────────────────────
    # Uygulama (api/worker) bağlantısı: RLS'ye TABİ, süper-kullanıcı OLMAYAN rol.
    database_url: str = "postgresql+psycopg://aegis_app:aegis_app@localhost:5432/aegis"
    # Migration/DDL için ayrıcalıklı bağlantı (owner/superuser). Boşsa database_url kullanılır.
    database_admin_url: str | None = None
    redis_url: str = "redis://localhost:6379/0"

    # ── Nesne depolama (MinIO / S3) — E1.4 ───────────────────────────────────
    object_storage_endpoint_url: str | None = None
    object_storage_bucket: str | None = None
    object_storage_access_key_id: str | None = None
    object_storage_secret_access_key: str | None = None
    object_storage_region: str = "auto"

    # ── Belge yükleme / çıkarım — E1.4 ───────────────────────────────────────
    # Azami belge boyutu (MB). Sınır hem depoyu hem çıkarım süresini korur.
    max_document_size_mb: int = 25
    # İndirme bağlantısı ömrü (saniye) — kısa tutulur, kalıcı erişim kapısı bırakmaz.
    document_download_url_ttl_seconds: int = 300

    # ── Dış zenginleştirme (GLEIF) — E1.4 ────────────────────────────────────
    # KVKK: yalnız LEI kodu (kamuya açık tanımlayıcı) dışarı çıkar; ad/adres/TCKN asla.
    # Her sorgu denetim olayı yazar. Kapatmak isteyen kurulum bunu false yapar.
    gleif_enabled: bool = True
    gleif_api_url: str = "https://api.gleif.org/api/v1"
    gleif_timeout_seconds: float = 15.0

    # ── Tarama motoru (yente) — E1.3 ─────────────────────────────────────────
    # KVKK: self-host; müşteri PII'si asla dış tarama API'sine gitmez.
    yente_url: str = "http://localhost:8001"
    # Sorgulanacak veri kümesi kapsamı. "default" = OpenSanctions birleşik kümesi;
    # MASAK varlık dondurma listesi özel bir FtM kümesi olarak manifest'e eklenir
    # (bkz. infra/yente/manifest.yml) ve "all" kapsamıyla birlikte sorgulanır.
    yente_dataset: str = "default"
    yente_algorithm: str = "logic-v1"
    # Senkron yol NFR'si tek varlık için < 30 sn; istemci zaman aşımı bunun altında
    # kalmalı ki API kullanıcıya zamanında "motor erişilemedi" diyebilsin.
    yente_timeout_seconds: float = 20.0
    # Worker (derin koşu) daha uzun bekleyebilir: kullanıcı ekran başında değil.
    yente_worker_timeout_seconds: float = 120.0

    # E-posta (SMTP). Boşsa gönderim kapalıdır; arayüz bunu açıkça gösterir.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None
    smtp_starttls: bool = True
    smtp_timeout_seconds: float = 20.0
    web_base_url: str = "http://localhost:3000"
    # Gece koşusu aynı varlığı bu süre içinde yeniden taramaz (görev yeniden teslim edilirse).
    monitoring_recheck_after_hours: int = 18

    # ── Tarama davranışı — E1.3 ──────────────────────────────────────────────
    # Özne başına yente'den istenen azami aday sayısı.
    screening_candidate_limit: int = 10
    # Bu sayıdan fazla özne içeren koşu senkron yolda çalışmaz; Celery'ye devredilir
    # (derin koşu). Eşik, NFR'yi (< 30 sn) korumak içindir.
    screening_sync_subject_limit: int = 5
    # Yaptırım verisi bayatlık eşiği (saat). Aşılırsa günlük senkron job'ı alarm üretir.
    sanctions_staleness_hours: int = 24
    # E2.3 risk puanı: "yüksek riskli yargı alanı" faktörünün ülke listesi (ISO-2, virgüllü).
    # Bilinçli olarak boş başlar: liste kurumun uyum politikasıdır ve güncel FATF listesine göre
    # kurum tarafından girilir; kodda tarihli bir liste bayatlar (ADR-0010).
    high_risk_countries: Annotated[list[str], NoDecode] = []
    # yente'nin yeniden indeksleme ucunu (``/updatez``) tetiklemek için jeton. Boşsa
    # yente'nin kendi otomatik yenilemesine güvenilir, job yalnız tazeliği ölçer.
    yente_update_token: str | None = None

    # ── MASAK malvarlığı dondurma listesi (özel FtM veri kümesi) — E1.3 ──────
    masak_dataset_name: str = "masak_dondurma"
    # Kaynak: ya makine-okur bir URL (doğrulandığında) ya da operatörün paylaşılan
    # hacme bıraktığı CSV. İkisi de boşsa MASAK yenileme adımı atlanır (job düşmez).
    masak_source_url: str | None = None
    masak_source_path: str | None = None
    # yente manifest'inin okuduğu FtM dosyası (api/worker/yente aynı hacmi paylaşır).
    masak_entities_path: str = "/manifests/masak/entities.ftm.json"

    # ── Saklama süresi (KVKK, Invariant 4) — E1.2 ────────────────────────────
    # Belge/dosya saklama süresi (yıl); ilişki bitiminden itibaren ≥5 yıl. İmha
    # job'ı (aegis_worker.tasks.retention) şimdilik kuru çalışır; E3.7'de silmeye döner.
    # 5'in altı kabul edilmez: saklama süresi yalnız uzatılabilir.
    document_retention_years: int = Field(default=5, ge=5)

    # ── Gözlemlenebilirlik ────────────────────────────────────────────────────
    sentry_dsn: str | None = None

    # ── Alan-düzeyi şifreleme (KVKK, Invariant 3) — E1.2 ─────────────────────
    # Hassas kolonlar (TCKN/vergi no; E1.4'te bağlanır) için AES-256-GCM anahtarı.
    # base64(32 bayt); `python -c "from aegis_core.security.encryption import
    # generate_key; print(generate_key())"`. Production'da zorunlu; asla git'e girmez.
    field_encryption_key: str | None = None

    # ── Kimlik ────────────────────────────────────────────────────────────────
    auth_secret: str | None = None
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 30
    password_reset_expire_minutes: int = 30
    # Dışarıdan kurum açma (POST /auth/register). Varsayılan kapalı: kurum hesabını operatör
    # ``scripts/kiraci_ac.py`` ile açar. Demo ve yük betikleri bu kolu açar.
    self_registration_enabled: bool = False

    # ── Oran sınırlama (login/register brute-force) ──────────────────────────
    auth_rate_limit_attempts: int = 5  # e-posta başına pencere içi deneme
    auth_rate_limit_ip_attempts: int = 20  # IP başına (ofis NAT'ı için daha gevşek)
    auth_rate_limit_window_seconds: int = 300
    # Güvenilir ters-proxy sayısı: X-Forwarded-For'un SONDAN kaç girdisinin güvenilir
    # altyapı (Next proxy / LB) tarafından eklendiği. 0 = XFF yok sayılır.
    trusted_proxy_count: int = 0

    # ── API anahtarı ve webhook (E3.4, ADR-0016) ─────────────────────────────
    # Anahtar başına dakikalık istek sınırı (Redis; Redis yoksa sınır atlanır, fail-open).
    api_key_rate_limit_per_minute: int = 120
    # Webhook hedefi: üretimde yalnız https ve herkese açık adres (SSRF). Geliştirme/test için
    # açılabilir; üretimde açık bırakılırsa müşteri URL'si iç ağa istek attırabilir.
    webhook_allow_http: bool = False
    webhook_allow_private: bool = False

    @field_validator("cors_origins", "high_risk_countries", mode="before")
    @classmethod
    def _split_csv_list(cls, value: object) -> object:
        """Virgülle ayrılmış env değerini (JSON değil, düz string) listeye ayrıştırır."""
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @model_validator(mode="after")
    def _enforce_production_hardening(self) -> Self:
        """Production'da güvensiz varsayılanlarla açılışı engeller (fail-fast)."""
        # Anahtar VERİLMİŞSE biçimi her ortamda doğrulanır: yanlış biçim (ör. URL-güvenli
        # base64) aksi hâlde ancak ilk TCKN yazımında ham bir binascii 500'üne dönüşüyordu.
        if self.field_encryption_key and not _is_valid_field_encryption_key(
            self.field_encryption_key
        ):
            raise ValueError(
                "FIELD_ENCRYPTION_KEY 32 baytlık standart base64 olmalıdır "
                "(aegis_core.security.encryption.generate_key ile üretin)."
            )
        if self.environment is Environment.PRODUCTION:
            if not self.auth_secret or len(self.auth_secret) < MIN_AUTH_SECRET_LENGTH:
                raise ValueError(
                    "Production'da AUTH_SECRET zorunludur ve en az "
                    f"{MIN_AUTH_SECRET_LENGTH} karakter olmalıdır "
                    "(`openssl rand -base64 32` ile üretin)."
                )
            if not self.field_encryption_key or not _is_valid_field_encryption_key(
                self.field_encryption_key
            ):
                raise ValueError(
                    "Production'da FIELD_ENCRYPTION_KEY zorunludur ve 32 baytlık base64 "
                    "olmalıdır (aegis_core.security.encryption.generate_key ile üretin)."
                )
            if self.debug:
                raise ValueError("Production'da DEBUG=true olamaz.")
            if self.webhook_allow_http or self.webhook_allow_private:
                raise ValueError(
                    "Production'da WEBHOOK_ALLOW_HTTP ve WEBHOOK_ALLOW_PRIVATE açılamaz: "
                    "müşterinin verdiği adres iç ağa istek attırabilirdi."
                )
        return self

    @property
    def is_production(self) -> bool:
        """Ortam production mı."""
        return self.environment is Environment.PRODUCTION

    @property
    def migration_database_url(self) -> str:
        """Migration/DDL için ayrıcalıklı bağlantı (yoksa uygulama URL'ine düşer)."""
        return self.database_admin_url or self.database_url


@lru_cache
def get_settings() -> Settings:
    """Önbelleğe alınmış tekil ayarlar örneği döndürür."""
    return Settings()
