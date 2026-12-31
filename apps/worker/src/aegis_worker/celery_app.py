"""Celery uygulaması — broker/backend Redis (ayarlardan).

Task'lar idempotent tasarlanır (Ürün Planı §9: yeniden deneme + idempotent job).
E1.3'te günlük OpenSanctions senkron job'ı beat programına eklenir.
"""

from __future__ import annotations

import asyncio
import sys

from celery import Celery
from celery.schedules import crontab

from aegis_core.config import get_settings
from aegis_core.observability import init_sentry
from aegis_core.queueing import (
    QUEUE_DEFAULT,
    TASK_BILLING_CLOSE,
    TASK_MONITORING_DIGEST,
    TASK_MONITORING_NIGHTLY,
    TASK_QUALITY_WEEKLY,
    TASK_RETENTION_DISPOSE,
    TASK_SANCTIONS_SYNC,
    TASK_SWEEP_STUCK,
    TASK_WEBHOOKS_DELIVER,
)

# Görevler ``asyncio.run`` ile async psycopg kullanır; Windows'un varsayılan Proactor
# döngüsünde psycopg async çalışmaz ve her görev InterfaceError ile düşer (conftest.py'deki
# kuralın worker karşılığı). Linux imajında etkisizdir.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


def create_celery_app() -> Celery:
    """Yapılandırılmış bir Celery uygulaması üretir."""
    settings = get_settings()
    init_sentry(settings)  # DSN yoksa no-op; CeleryIntegration task hatalarını yakalar
    app = Celery(
        "aegis",
        broker=settings.redis_url,
        backend=settings.redis_url,
        include=[
            "aegis_worker.tasks.system",
            "aegis_worker.tasks.retention",
            "aegis_worker.tasks.sanctions",
            "aegis_worker.tasks.screening",
            "aegis_worker.tasks.documents",
            "aegis_worker.tasks.monitoring",
            "aegis_worker.tasks.batch",
            "aegis_worker.tasks.webhooks",
            "aegis_worker.tasks.quality",
            "aegis_worker.tasks.billing",
        ],
    )
    app.conf.update(
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        task_track_started=True,
        worker_prefetch_multiplier=1,
        task_default_queue=QUEUE_DEFAULT,
        result_expires=3600,
        timezone="UTC",
        enable_utc=True,
        beat_schedule={
            # E1.2 saklama süresi imhası (şimdilik kuru çalışma).
            "retention-dispose-daily": {
                "task": TASK_RETENTION_DISPOSE,
                "schedule": crontab(hour=3, minute=30),
            },
            # E1.3 yaptırım verisi senkronu + tazelik metriği + bayatlık alarmı.
            # Saat 02:00 UTC: OpenSanctions günlük dışa aktarımından sonra, imha
            # job'ından önce koşar; böylece tazelik alarmı sabah ilk iş görülür.
            "sanctions-sync-daily": {
                "task": TASK_SANCTIONS_SYNC,
                "schedule": crontab(hour=2, minute=0),
            },
            # E2.4 izleme-lite: senkrondan sonra, yeni veri kümesiyle yeniden tarama + fark.
            "monitoring-nightly": {
                "task": TASK_MONITORING_NIGHTLY,
                "schedule": crontab(hour=2, minute=45),
            },
            # E3.1 günlük özet: "özet" tercihli alarmlar ve gidememiş bildirimler (İstanbul 08:30).
            "monitoring-digest-daily": {
                "task": TASK_MONITORING_DIGEST,
                "schedule": crontab(hour=5, minute=30),
            },
            # E3.4 webhook teslimi: zamanı gelen teslimler (yeniden deneme takvimi dahil).
            # E3.6 haftalık eşleşme kalitesi ölçümü (Pazartesi 04:00 UTC): eğilim kaydı.
            # E3.5 önceki dönemin kullanım dökümü (her gün denenir; dönem başına tek satır).
            "billing-close-period": {
                "task": TASK_BILLING_CLOSE,
                "schedule": crontab(hour=3, minute=15),
            },
            "quality-weekly": {
                "task": TASK_QUALITY_WEEKLY,
                "schedule": crontab(hour=4, minute=0, day_of_week=1),
            },
            # Kuyruk mesajı kaybolan iş sonsuza dek "sırada" görünmesin.
            "sweep-stuck": {
                "task": TASK_SWEEP_STUCK,
                "schedule": crontab(minute="*/15"),
            },
            "webhooks-deliver": {
                "task": TASK_WEBHOOKS_DELIVER,
                "schedule": 30.0,
            },
        },
    )
    return app


celery_app = create_celery_app()
