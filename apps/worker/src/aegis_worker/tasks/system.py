"""Sistem/sağlık task'ları."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from aegis_core.batch import service as batch_service
from aegis_core.db import create_engine, create_session_factory
from aegis_core.db.tenant import set_tenant_context
from aegis_core.documents import service as document_service
from aegis_core.logging import get_logger
from aegis_core.models import Organization
from aegis_core.queueing import TASK_BATCH_PROCESS, TASK_PING, TASK_SWEEP_STUCK
from aegis_core.screening import service as screening_service
from aegis_worker.celery_app import celery_app

logger = get_logger("aegis.worker.system")

STUCK_AFTER = timedelta(hours=3)
"""Kuyrukta bu kadar bekleyen iş kaybolmuş sayılır. Yoğun bir toplu taramanın arkasında
bekleyen sağlam işi kesmeyecek kadar uzun tutulur."""


@celery_app.task(name=TASK_PING)
def ping() -> str:
    """Basit sağlık task'ı — ``"pong"`` döner (worker canlılığı doğrulaması)."""
    return "pong"


async def _sweep(now: datetime) -> dict[str, int]:
    engine = create_engine()
    factory = create_session_factory(engine)
    cutoff = now - STUCK_AFTER
    totals = {"screenings": 0, "documents": 0, "batches": 0, "failed_tenants": 0}
    try:
        async with factory() as session:
            tenant_ids = list(await session.scalars(select(Organization.id)))
        for tenant_id in tenant_ids:
            try:
                async with factory() as session, session.begin():
                    await set_tenant_context(session, tenant_id)
                    screenings = await screening_service.fail_stuck_screenings(
                        session, older_than=cutoff
                    )
                    documents = await document_service.fail_stuck_extractions(
                        session, older_than=cutoff
                    )
                    batches = await batch_service.stalled_batches(session, older_than=cutoff)
                for batch_id in batches:
                    celery_app.send_task(
                        TASK_BATCH_PROCESS,
                        kwargs={"tenant_id": str(tenant_id), "batch_id": str(batch_id)},
                    )
                totals["screenings"] += screenings
                totals["documents"] += documents
                totals["batches"] += len(batches)
            except Exception:
                totals["failed_tenants"] += 1
                logger.exception("takili_is_taramasi_hatasi", tenant_id=str(tenant_id))
        if any(totals.values()):
            logger.warning("takili_isler", **totals)
        return totals
    finally:
        await engine.dispose()


@celery_app.task(name=TASK_SWEEP_STUCK)
def sweep_stuck() -> dict[str, int]:
    """Kuyrukta kalmış tarama ve çıkarımı "başarısız" yapar, duran toplu işi sürdürür."""
    return asyncio.run(_sweep(datetime.now(UTC)))
