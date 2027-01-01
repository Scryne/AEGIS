"""Kök test yapılandırması: platform shim + paylaşılan entegrasyon fixture'ları.

Entegrasyon testleri (``-m integration``) varsayılan olarak Docker ister: bir PostgreSQL 16
ve bir Redis konteyneri testcontainers ile ayağa kaldırılır. Docker'sız makinede
``AEGIS_TEST_PG_SERVER`` ve ``AEGIS_TEST_REDIS_URL`` hazır sunuculara yönlendirir.
Migration'lar **ayrıcalıklı** ``aegis`` rolüyle uygulanır; uygulama RLS'ye tabi
``aegis_app`` rolüyle bağlanır — süper kullanıcı RLS'yi baypas ederdi (ADR-0002). Bu
ayrım, kiracılar-arası izolasyon garantisinin DB düzeyinde gerçekten çalıştığını
doğrulamanın ön koşuludur.
"""

from __future__ import annotations

import asyncio
import os
import sys
from collections.abc import Iterator
from pathlib import Path

import pytest

# Windows'ta psycopg async, ProactorEventLoop ile çalışmaz; selector şart.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

PROJECT_ROOT = Path(__file__).resolve().parent


def _yerel_ayarlari_kes() -> None:
    """Testler geliştiricinin ``.env``ini ve kabuk değişkenlerini görmez.

    Kesilmezse yalnız sunucu adı taklit edilen bir test gerçek SMTP kullanıcı/parolasını ya da
    depo anahtarını taşırdı; CI'da ``.env`` olmadığı için bu hiç görünmezdi
    (``packages/core/tests/test_ayar_yalitimi.py`` kanıtlar).
    """
    from aegis_core.config import Settings

    Settings.model_config["env_file"] = None
    for name in Settings.model_fields:
        os.environ.pop(name.upper(), None)


_yerel_ayarlari_kes()

APP_ROLE = "aegis_app"
APP_PASSWORD = "aegis_app"
TEST_AUTH_SECRET = "test-secret-please-change-in-prod-0123456789"
# E1.4: TCKN kolonu şifrelidir (ADR-0005). Sabit test anahtarı, kör indeksin
# (blind_index) koşular arasında kararlı kalmasını da sağlar.
TEST_FIELD_ENCRYPTION_KEY = "YWVnaXMtdGVzdC1maWVsZC1rZXktMzJieXRlcyEhISE="
# Docker'sız yolda sunucu başına tek test oturumu (pg_try_advisory_lock anahtarı; "AEGIS" ASCII).
_OTURUM_KILIDI = 0x41454749


def _hazirla(admin_url: str, host: str, port: int | str) -> Iterator[str]:
    """Migration'ları ayrıcalıklı rolle uygular, RLS'ye tabi app rolünü kurar, app URL'ini verir."""
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine, text

    from aegis_core.config import get_settings

    os.environ["DATABASE_ADMIN_URL"] = admin_url
    os.environ["DATABASE_URL"] = admin_url
    get_settings.cache_clear()

    cfg = Config(str(PROJECT_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(PROJECT_ROOT / "migrations"))
    command.upgrade(cfg, "head")

    admin_engine = create_engine(admin_url)
    with admin_engine.begin() as conn:
        conn.execute(text(f"CREATE ROLE {APP_ROLE} LOGIN PASSWORD '{APP_PASSWORD}'"))
        conn.execute(text(f"GRANT USAGE ON SCHEMA public TO {APP_ROLE}"))
        conn.execute(
            text(
                f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {APP_ROLE}"
            )
        )
        # Append-only denetim izi: production'da initdb blanket verir, migration
        # 0002 audit_event için UPDATE/DELETE geri alır. Testte rol migration'dan
        # SONRA yaratıldığından revoke'u burada yansıtırız (yoksa blanket grant
        # migration'ın revoke'unu ezerdi). Trigger katmanı rolden bağımsızdır.
        conn.execute(text(f"REVOKE UPDATE, DELETE ON audit_event FROM {APP_ROLE}"))
    admin_engine.dispose()

    app_url = f"postgresql+psycopg://{APP_ROLE}:{APP_PASSWORD}@{host}:{port}/aegis"
    try:
        yield app_url
    finally:
        for key in ("DATABASE_URL", "DATABASE_ADMIN_URL"):
            os.environ.pop(key, None)
        get_settings.cache_clear()


def _yerel_sunucu(server_url: str) -> Iterator[str]:
    """Docker'sız yol: ``AEGIS_TEST_PG_SERVER`` (ör. ``postgresql+psycopg://postgres@127.0.0.1:55432``)
    gösteren hazır bir PostgreSQL 16'da her oturum ``aegis`` veritabanını ve rollerini sıfırdan
    kurar; konteynerdeki taze durumla aynı başlangıç."""
    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url

    server = make_url(server_url)
    # Aynı sunucuda ikinci bir test oturumu ``aegis`` veritabanını FORCE ile düşürür ve birincinin
    # bağlantılarını koparır: birinci oturumda rastgele bir test düşer (2026-11-12'de UBO yalıtım
    # testi böyle düştü). Oturum boyu tutulan danışma kilidi ikinciyi baştan, açık mesajla durdurur.
    kilit = create_engine(server.set(database="postgres"), isolation_level="AUTOCOMMIT")
    kilit_conn = kilit.connect()
    kilit_alindi = kilit_conn.execute(
        text("SELECT pg_try_advisory_lock(:k)"), {"k": _OTURUM_KILIDI}
    ).scalar()
    if not kilit_alindi:
        kilit_conn.close()
        kilit.dispose()
        pytest.exit(
            "Bu PostgreSQL sunucusunda başka bir AEGIS entegrasyon oturumu çalışıyor; "
            "aynı anda ikinci oturum onun veritabanını düşürürdü. Bitmesini bekleyin.",
            returncode=3,
        )
    maint = create_engine(server.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with maint.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS aegis WITH (FORCE)"))
        conn.execute(text(f"DROP ROLE IF EXISTS {APP_ROLE}"))
        conn.execute(
            text(
                "DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'aegis') "
                "THEN CREATE ROLE aegis LOGIN SUPERUSER PASSWORD 'aegis'; END IF; END $$"
            )
        )
        conn.execute(text("CREATE DATABASE aegis OWNER aegis"))
    maint.dispose()
    admin_url = server.set(username="aegis", password="aegis", database="aegis").render_as_string(
        hide_password=False
    )
    try:
        yield from _hazirla(admin_url, server.host or "127.0.0.1", server.port or 5432)
    finally:
        maint = create_engine(server.set(database="postgres"), isolation_level="AUTOCOMMIT")
        with maint.connect() as conn:
            conn.execute(text("DROP DATABASE IF EXISTS aegis WITH (FORCE)"))
            conn.execute(text(f"DROP ROLE IF EXISTS {APP_ROLE}"))
        maint.dispose()
        kilit_conn.close()  # bağlantı kapanınca danışma kilidi de bırakılır
        kilit.dispose()


@pytest.fixture(scope="session")
def app_database_url() -> Iterator[str]:
    """pgvector'suz PostgreSQL 16 + migration + non-superuser app rolü döndürür.

    Varsayılan: testcontainers. ``AEGIS_TEST_PG_SERVER`` verilirse Docker'sız, hazır sunucu.
    """
    server_url = os.environ.get("AEGIS_TEST_PG_SERVER")
    if server_url:
        yield from _yerel_sunucu(server_url)
        return
    postgres_container = pytest.importorskip("testcontainers.postgres").PostgresContainer
    with postgres_container(
        "postgres:16",
        username="aegis",
        password="aegis",
        dbname="aegis",
        driver="psycopg",
    ) as postgres:
        yield from _hazirla(
            postgres.get_connection_url(),
            postgres.get_container_host_ip(),
            postgres.get_exposed_port(5432),
        )


@pytest.fixture
def admin_database_url(app_database_url: str) -> str:
    """Ayrıcalıklı (superuser ``aegis``) bağlantı URL'i — trigger devre dışı bırakma /
    kurcalama simülasyonu gibi DBA-düzeyi senaryoları için (bkz. hash zinciri testi)."""
    return os.environ["DATABASE_ADMIN_URL"]


@pytest.fixture(scope="session")
def redis_url() -> Iterator[str]:
    """Testcontainers Redis 7 örneği (oran sınırlama gerçek Redis'e sayar).

    ``AEGIS_TEST_REDIS_URL`` verilirse Docker'sız, hazır bir Redis kullanılır; oturum
    başında boşaltılır.
    """
    hazir = os.environ.get("AEGIS_TEST_REDIS_URL")
    if hazir:
        import redis

        redis.Redis.from_url(hazir).flushdb()
        yield hazir
        return
    from testcontainers.core.container import DockerContainer
    from testcontainers.core.waiting_utils import wait_for_logs

    container = DockerContainer("redis:7-alpine").with_exposed_ports(6379)
    container.start()
    try:
        wait_for_logs(container, "Ready to accept connections", timeout=30)
        host = container.get_container_host_ip()
        port = container.get_exposed_port(6379)
        yield f"redis://{host}:{port}/0"
    finally:
        container.stop()


@pytest.fixture
def api_client(app_database_url: str, redis_url: str) -> Iterator[object]:
    """Uygulamayı (RLS'ye tabi app rolüyle) bir TestClient olarak sunar."""
    from fastapi.testclient import TestClient

    from aegis_core.config import get_settings

    os.environ["DATABASE_URL"] = app_database_url
    os.environ["REDIS_URL"] = redis_url
    os.environ["AUTH_SECRET"] = TEST_AUTH_SECRET
    os.environ["SELF_REGISTRATION_ENABLED"] = "true"  # testler kurumlarını bu uçtan açar
    os.environ["FIELD_ENCRYPTION_KEY"] = TEST_FIELD_ENCRYPTION_KEY
    get_settings.cache_clear()

    # Oran sınırlama gerçek Redis'e sayar; önceki koşulardan kalan rl:* anahtarları
    # kayıt/giriş uçlarını 429'a düşürebilir — her kurulumda temizlenir (yalnız rl:*).
    import redis as redis_sync

    try:
        client = redis_sync.Redis.from_url(redis_url)
        stale = list(client.scan_iter("rl:*"))
        if stale:
            client.delete(*stale)
        client.close()
    except redis_sync.RedisError:
        pass

    from aegis_api.main import create_app

    with TestClient(create_app()) as client:
        yield client
    get_settings.cache_clear()
