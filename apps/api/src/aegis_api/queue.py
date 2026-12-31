"""Kuyruk üreticisi — API, işleri **ada göre** yayınlar (worker kodunu import etmez).

``aegis_core.queueing`` yalnız task adlarını tanımlar; burada o adlara Celery'nin
``send_task``ı ile mesaj bırakılır. Bu ayrım sayesinde API imajı worker'ın bağımlılık
ağacını (Docling, tarama kütüphaneleri …) taşımak zorunda kalmaz.
"""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from celery import Celery
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from aegis_api.errors import ServiceUnavailableError
from aegis_core.db.tenant import set_tenant_context
from aegis_core.logging import get_logger
from aegis_core.queueing import QUEUE_DEFAULT

logger = get_logger("aegis.api.queue")

DISPATCH_TIMEOUT_SECONDS = 15.0
_PENDING = "aegis_after_commit"

type FailureHandler = Callable[[AsyncSession], Awaitable[None]]


@lru_cache(maxsize=4)
def get_producer(broker_url: str) -> Celery:
    """Broker başına tek (önbelleğe alınmış) üretici istemci döndürür."""
    return Celery("aegis-producer", broker=broker_url)


def dispatch(
    task_name: str,
    *,
    kwargs: dict[str, Any],
    redis_url: str,
    queue: str = QUEUE_DEFAULT,
    task_id: str | None = None,
) -> str:
    """Bir işi kuyruğa bırakır ve task kimliğini döndürür.

    Mesaj gövdesi, veritabanına maskeli yazdığımız kimlik numaralarını taşıyabilir
    (bkz. derin tarama ucu): broker kendi ortamımızdadır ve mesaj işlendiğinde silinir.
    """
    result = get_producer(redis_url).send_task(
        task_name, kwargs=kwargs, queue=queue, task_id=task_id
    )
    logger.info("kuyruga_alindi", task=task_name, task_id=str(result.id), queue=queue)
    return str(result.id)


@dataclass(frozen=True)
class _PendingJob:
    task_name: str
    task_id: str
    kwargs: dict[str, Any]
    redis_url: str
    on_failure: FailureHandler | None
    failure_message: str | None


def enqueue_after_commit(
    session: AsyncSession,
    task_name: str,
    *,
    kwargs: dict[str, Any],
    redis_url: str,
    on_failure: FailureHandler | None = None,
    failure_message: str | None = None,
) -> str:
    """İşi, isteğin işlemi **commit edildikten sonra** kuyruğa bırakır; görev kimliğini döndürür.

    Commit'ten önce bırakılan işi worker hemen alırsa kaydı göremez ve bitirir; kayıt sonsuza
    dek "sırada" kalırdı. Kuyruğa ulaşılamazsa ``on_failure`` yeni bir işlemde kaydın durumunu
    düzeltir; ``failure_message`` verilmişse istemci 503 alır.
    """
    task_id = str(uuid.uuid4())
    session.info.setdefault(_PENDING, []).append(
        _PendingJob(task_name, task_id, kwargs, redis_url, on_failure, failure_message)
    )
    return task_id


async def flush_after_commit(
    session: AsyncSession, factory: async_sessionmaker[AsyncSession], tenant_id: uuid.UUID
) -> None:
    """Commit'i bekleyen işleri kuyruğa bırakır (kiracı oturumu bağımlılığı çağırır)."""
    jobs: list[_PendingJob] = session.info.pop(_PENDING, [])
    for job in jobs:
        try:
            # Celery istemcisi senkrondur: olay döngüsünü bloke etmemesi için havuzda çalışır.
            await asyncio.wait_for(
                asyncio.to_thread(
                    dispatch,
                    job.task_name,
                    kwargs=job.kwargs,
                    redis_url=job.redis_url,
                    task_id=job.task_id,
                ),
                timeout=DISPATCH_TIMEOUT_SECONDS,
            )
        except Exception as exc:
            logger.exception("kuyruga_alinamadi", task=job.task_name)
            if job.on_failure is not None:
                async with factory() as fresh, fresh.begin():
                    await set_tenant_context(fresh, tenant_id)
                    await job.on_failure(fresh)
            if job.failure_message is not None:
                raise ServiceUnavailableError(job.failure_message) from exc
