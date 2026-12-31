"""İzleme-lite servisi (E2.4): izleme bayrağı, yeniden tarama + fark, alarm, onay.

Akış (varlık başına, gece senkronundan sonra): kütükteki özneler ve kiracı eşikleriyle elle
taramayla **aynı** koşu (``screening.entity_run``) → aynı varlığın önceki tamamlanmış koşusuyla
yapısal fark (``monitoring.diff``) → önemliyse ``monitoring_alert`` + denetim olayı.

Önceki koşunun kararları: gece koşuları insan tarafından incelenmeyebilir; bu yüzden önceki
koşunun her adayına, o kaydın **en son insan kararı** (varlığın tüm geçmişinden) uygulanır.
Böylece bir kez elenen yanlış pozitif her gece yeniden alarm üretmez.

Eposta kanalı yoktur (projede SMTP altyapısı yok); alarm uygulama içinde listelenir.

Tam izleme (E3.1, ADR-0014): alarm yazılınca derecesi (``monitoring/severity.py``) belirlenir,
varlığın risk puanı yeniden kayda geçirilir (önceki/sonraki alarmda saklanır) ve ``critical`` /
``high`` alarm bir vaka açar (``critical`` → EDD işaretli). Hepsi aynı alt işlemde: biri
başarısız olursa alarm da yazılmaz, gece koşusu ertesi gün aynı farkı yeniden bulur.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from aegis_core.cases import service as case_service
from aegis_core.config import Settings
from aegis_core.db.tenant import set_tenant_context
from aegis_core.logging import get_logger
from aegis_core.models import (
    AlertStatus,
    AuditAction,
    Entity,
    EntityStatus,
    MonitoringAlert,
    MonitoringRun,
    Screening,
    ScreeningStatus,
)
from aegis_core.monitoring.diff import CandidateView, diff_candidates
from aegis_core.monitoring.severity import RANK, Severity, alert_severity
from aegis_core.reports import score_service
from aegis_core.screening import service as screening_service
from aegis_core.screening.decisions import (
    DecisionBook,
    SubjectIdentity,
    candidate_identity,
    identities_by_key,
    load_decisions,
    screened_identities,
)
from aegis_core.screening.entity_run import load_thresholds, subjects_for_entity
from aegis_core.screening.thresholds import ScreeningThresholds
from aegis_core.screening.topics import has_sanction_topic
from aegis_core.screening.yente import YenteClient
from aegis_core.services import audit as audit_service
from aegis_core.webhooks import service as webhook_service

logger = get_logger("aegis.monitoring")


async def set_monitored(
    session: AsyncSession,
    entity: Entity,
    monitored: bool,
    *,
    tenant_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    actor_role: str | None,
) -> Entity:
    if entity.monitored == monitored:
        return entity
    entity.monitored = monitored
    await session.flush()
    await audit_service.record_event(
        session,
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=AuditAction.MONITORING_TOGGLE,
        object_type="entity",
        object_id=str(entity.id),
        payload={"monitored": monitored},
    )
    return entity


# Bir öznenin son sonucunu ararken geriye bakılan koşu sayısı (kısmi koşular dahil).
BASELINE_RUNS = 20


async def _views(
    session: AsyncSession,
    screening: Screening,
    *,
    subjects: Sequence[SubjectIdentity],
    decisions: DecisionBook | None = None,
) -> list[CandidateView]:
    """Koşunun adayları, konumdan bağımsız özne kimliğiyle.

    ``subjects`` bugünkü koşunun özneleridir: eski aday, uyumlu olduğu bugünkü öznenin
    anahtarını alır. Bugün taranmayan özneye ait eski adaylar karşılaştırmaya girmez;
    yöneticinin ayrılması liste değişikliği değildir.
    """
    by_key = identities_by_key(screening.subjects)
    views = []
    for c in await screening_service.list_candidates(session, screening.id):
        identity = candidate_identity(c, by_key)
        current = next((s for s in subjects if s.compatible(identity)), None)
        if current is None:
            continue
        decision, automatic = c.decision, c.decided_automatically
        human = decisions.find(identity, c.external_id) if decisions else None
        if human is not None:
            decision, automatic = human.candidate.decision, False
        views.append(
            CandidateView(
                subject_key=current.key,
                subject_name=c.subject_name,
                external_id=c.external_id,
                caption=c.caption,
                score=c.score,
                topics=tuple(c.topics or ()),
                decision=decision,
                decided_automatically=automatic,
            )
        )
    return views


async def _recent_runs(session: AsyncSession, entity_id: uuid.UUID) -> list[Screening]:
    rows = await session.scalars(
        select(Screening)
        .where(
            Screening.entity_id == entity_id,
            Screening.status.in_((ScreeningStatus.COMPLETED.value, ScreeningStatus.FAILED.value)),
        )
        .order_by(Screening.created_at.desc(), Screening.id.desc())
        .limit(BASELINE_RUNS)
    )
    return list(rows)


async def _previous_state(
    session: AsyncSession,
    runs: Sequence[Screening],
    subjects: Sequence[SubjectIdentity],
    decisions: DecisionBook,
) -> tuple[list[CandidateView], Screening | None]:
    """Her öznenin **sonuç alınan son** koşusundaki adaylar; (adaylar, en yeni koşu)."""
    remaining = list(subjects)
    views: list[CandidateView] = []
    newest: Screening | None = None
    for run in runs:
        if not remaining:
            break
        seen = screened_identities(run)
        here = [s for s in remaining if any(s.compatible(i) for i in seen)]
        if not here:
            continue
        newest = newest or run
        views += await _views(session, run, subjects=here, decisions=decisions)
        remaining = [s for s in remaining if s not in here]
    return views, newest


@dataclass(frozen=True)
class MonitorOutcome:
    alert: MonitoringAlert | None = None
    failure: str | None = None
    """Sonuç hiç ya da kısmen alınamadı: temiz sonuçtan ayrı tutulur, koşu kaydına yazılır."""


async def monitor_entity(
    session: AsyncSession,
    client: YenteClient,
    *,
    tenant_id: uuid.UUID,
    entity: Entity,
    settings: Settings,
) -> MonitorOutcome:
    """Varlığı yeniden tarar; önceki koşuya göre önemli fark varsa alarm yazar."""
    # Elle koşu ile gece koşusu aynı varlıkta çakışırsa ikincisi birinciyi bekler; yoksa ikisi
    # de aynı eski koşuyla karşılaştırıp aynı alarmı iki kez yazardı.
    await session.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
        {"key": f"aegis.monitor:{entity.id}"},
    )
    earlier = await _recent_runs(session, entity.id)
    screening = await screening_service.run_screening(
        session,
        client,
        tenant_id=tenant_id,
        subjects=await subjects_for_entity(session, entity),
        thresholds=await load_thresholds(session),
        dataset=settings.yente_dataset,
        algorithm=settings.yente_algorithm,
        requested_by_user_id=None,
        requested_by_role="monitoring",
        entity_id=entity.id,
        retention_years=settings.document_retention_years,
        limit=settings.screening_candidate_limit,
        max_subjects=screening_service.MAX_ENTITY_SUBJECTS,
    )
    screened = screened_identities(screening)
    failure = None
    if screening.status != ScreeningStatus.COMPLETED.value:
        logger.warning("izleme_taramasi_basarisiz", entity_id=str(entity.id))
        # Sonuç YOK temiz demek değildir. Hata fırlatılmaz: başarısız tarama kaydı ve
        # denetim olayı savepoint geri alınınca kaybolurdu.
        failure = (
            f"{len(screening.subjects) - len(screened)} özne taranamadı; onlar için sonuç yok."
            if screened
            else "Tarama motoruna ulaşılamadı; sonuç yok."
        )
        if not screened:
            return MonitorOutcome(failure=failure)

    decisions = await load_decisions(session, entity.id)
    before_views, previous = await _previous_state(session, earlier, screened, decisions)
    current_views = await _views(session, screening, subjects=screened)
    if previous is None:
        # İlk koşu taban çizgisidir ve sıradan adaylar için alarm üretmez; ama izleme açıldığı
        # anda duran bir yaptırım ya da yüksek skorlu aday sessiz kalamaz.
        logger.info("izleme_taban_kosusu", entity_id=str(entity.id))
        thresholds = ScreeningThresholds.from_mapping(dict(screening.thresholds))
        current_views = [
            v
            for v in current_views
            if v.score >= thresholds.auto_flag_at or has_sanction_topic(v.topics)
        ]
    diff = diff_candidates(before_views, current_views)
    if not diff.material:
        return MonitorOutcome(failure=failure)
    diff_dict = diff.to_dict()
    severity = alert_severity(diff_dict["items"])
    alert = MonitoringAlert(
        tenant_id=tenant_id,
        entity_id=entity.id,
        screening_id=screening.id,
        previous_screening_id=previous.id if previous else None,
        diff=diff_dict,
        status=AlertStatus.OPEN.value,
        severity=severity.value,
    )
    session.add(alert)
    await session.flush()
    await audit_service.record_event(
        session,
        tenant_id=tenant_id,
        actor_role="monitoring",
        action=AuditAction.MONITORING_ALERT,
        object_type="monitoring_alert",
        object_id=str(alert.id),
        payload={
            "entity_id": str(entity.id),
            "screening_id": str(screening.id),
            "previous_screening_id": str(previous.id) if previous else None,
            "kinds": sorted({i.kind for i in diff.items}),
            "severity": severity.value,
        },
    )

    # Otomatik yeniden değerlendirme: puan kayda geçer, alarm önce/sonra farkını taşır.
    before = await score_service.latest_snapshot(session, entity.id)
    snap, created = await score_service.snapshot(
        session,
        tenant_id=tenant_id,
        entity=entity,
        reason="monitoring_alert",
        actor_user_id=None,
        actor_role="monitoring",
        high_risk_countries=settings.high_risk_countries,
        retention_years=settings.document_retention_years,
    )
    alert.reassessment = {
        "snapshot_id": str(snap.id),
        "score_before": before.score if before else None,
        "band_before": before.band if before else None,
        "score_after": snap.score,
        "band_after": snap.band,
        "recorded_new": created,
    }

    case = None
    if RANK[severity] >= RANK[Severity.HIGH]:
        case = await case_service.open_from_alert(
            session, tenant_id=tenant_id, alert=alert, entity=entity, severity=severity.value
        )
    await webhook_service.emit(
        session,
        tenant_id=tenant_id,
        event="alert.raised",
        data={
            "alert_id": str(alert.id),
            "entity_id": str(entity.id),
            "severity": severity.value,
            "kinds": sorted({i.kind for i in diff.items}),
            "case_id": str(case.id) if case else None,
        },
    )
    await session.flush()
    return MonitorOutcome(alert=alert, failure=failure)


async def monitored_entities(session: AsyncSession) -> list[Entity]:
    rows = await session.scalars(
        select(Entity)
        .where(Entity.monitored.is_(True), Entity.status == EntityStatus.ACTIVE.value)
        .order_by(Entity.created_at)
    )
    return list(rows)


async def _recently_checked(
    session: AsyncSession, entity_id: uuid.UUID, *, since: datetime
) -> bool:
    found = await session.scalar(
        select(Screening.id)
        .where(
            Screening.entity_id == entity_id,
            # Kullanıcısız koşu izleme ya da sistem taramasıdır; elle tarama tekrarı engellemez.
            Screening.requested_by_user_id.is_(None),
            Screening.status == ScreeningStatus.COMPLETED.value,
            Screening.created_at >= since,
        )
        .limit(1)
    )
    return found is not None


type SessionScope = Callable[[], AbstractAsyncContextManager[AsyncSession]]
"""Bir işin yürüyeceği, çıkışta kalıcılaşan oturum."""


def tenant_scope(factory: async_sessionmaker[AsyncSession], tenant_id: uuid.UUID) -> SessionScope:
    """Her girişte kiracı bağlamlı **ayrı** işlem açar.

    Bütün varlıklar tek işlemde taransaydı ilk denetim olayının aldığı zincir kilidi koşunun
    sonuna kadar tutulur, kiracının diğer bütün yazımları o süre boyunca beklerdi; koşunun
    sonundaki bir hata da gecenin tamamını geri alırdı.
    """

    @asynccontextmanager
    async def scope() -> AsyncIterator[AsyncSession]:
        async with factory() as session, session.begin():
            await set_tenant_context(session, tenant_id)
            yield session

    return scope


def _nested_scope(session: AsyncSession) -> SessionScope:
    @asynccontextmanager
    async def scope() -> AsyncIterator[AsyncSession]:
        async with session.begin_nested():
            yield session

    return scope


async def _attempt(
    scope: SessionScope,
    client: YenteClient,
    *,
    tenant_id: uuid.UUID,
    entity_id: uuid.UUID,
    settings: Settings,
) -> tuple[bool, str | None]:
    """Tek varlık, tek deneme: (alarm üretti mi, hata nedeni)."""
    try:
        async with scope() as session:
            entity = await session.get(Entity, entity_id)
            if entity is None or not entity.monitored:
                return False, None  # koşu sürerken izlemeden çıkarıldı
            outcome = await monitor_entity(
                session, client, tenant_id=tenant_id, entity=entity, settings=settings
            )
        return outcome.alert is not None, outcome.failure
    except Exception:  # bir varlığın hatası diğerlerini durdurmaz
        logger.exception("izleme_varlik_hatasi", entity_id=str(entity_id))
        return False, "Beklenmeyen hata; ayrıntı sunucu kaydında."


async def run_for_tenant(
    session: AsyncSession,
    client: YenteClient,
    *,
    tenant_id: uuid.UUID,
    settings: Settings,
    trigger: str = "manual",
) -> dict[str, int]:
    """``run_monitoring``in çağıranın işlemi içinde yürüyen biçimi (varlık başına savepoint)."""
    return await run_monitoring(
        _nested_scope(session), client, tenant_id=tenant_id, settings=settings, trigger=trigger
    )


async def run_monitoring(
    scope: SessionScope,
    client: YenteClient,
    *,
    tenant_id: uuid.UUID,
    settings: Settings,
    trigger: str = "manual",
) -> dict[str, int]:
    """İzlenen varlıkları tarar, koşu kaydını yazar.

    Gece koşusu görev yeniden teslim edilirse aynı varlığı iki kez taramaz; elle koşu hep tarar.
    Düşen varlıklar döngü sonunda bir kez daha denenir: geçici motor kesintisi dosyayı kaçırmasın.
    Kalıcı hata ``failures`` içinde kalır (işlenemeyen iş kuyruğu); sonraki koşu yeniden dener.
    """
    started = datetime.now(UTC)
    clock = time.monotonic()
    since = started - timedelta(hours=settings.monitoring_recheck_after_hours)
    checked = alerts = skipped = 0
    pending: list[tuple[uuid.UUID, str]] = []
    async with scope() as session:
        watched = [(e.id, e.name) for e in await monitored_entities(session)]
    for entity_id, name in watched:
        if trigger == "nightly":
            async with scope() as session:
                recent = await _recently_checked(session, entity_id, since=since)
            if recent:
                skipped += 1
                continue
        checked += 1
        raised, reason = await _attempt(
            scope, client, tenant_id=tenant_id, entity_id=entity_id, settings=settings
        )
        alerts += int(raised)
        if reason is not None:
            pending.append((entity_id, name))
    first_pass_ms = int((time.monotonic() - clock) * 1000)

    retried = len(pending)
    failures: list[dict[str, str]] = []
    for entity_id, name in pending:
        raised, reason = await _attempt(
            scope, client, tenant_id=tenant_id, entity_id=entity_id, settings=settings
        )
        alerts += int(raised)
        if reason is not None:
            failures.append({"entity_id": str(entity_id), "entity_name": name, "reason": reason})

    finished = datetime.now(UTC)
    duration_ms = int((time.monotonic() - clock) * 1000)
    async with scope() as session:
        session.add(
            MonitoringRun(
                tenant_id=tenant_id,
                trigger=trigger,
                started_at=started,
                finished_at=finished,
                duration_ms=duration_ms,
                checked=checked,
                skipped=skipped,
                alerts=alerts,
                failed=len(failures),
                retried=retried,
                failures=failures,
                stages={"first_pass_ms": first_pass_ms, "retry_ms": duration_ms - first_pass_ms},
            )
        )
    logger.info(
        "izleme_kosusu",
        tenant_id=str(tenant_id),
        trigger=trigger,
        checked=checked,
        skipped=skipped,
        alerts=alerts,
        failed=len(failures),
        retried=retried,
        duration_ms=duration_ms,
    )
    return {"checked": checked, "alerts": alerts, "failed": len(failures), "skipped": skipped}


async def latest_runs(session: AsyncSession, *, limit: int = 7) -> list[MonitoringRun]:
    rows = await session.scalars(
        select(MonitoringRun).order_by(MonitoringRun.started_at.desc()).limit(limit)
    )
    return list(rows)


def severity_of(alert: MonitoringAlert) -> Severity:
    """Kayıtlı derece; 0012 öncesi satırda farktan yeniden hesaplanır."""
    if alert.severity:
        return Severity(alert.severity)
    return alert_severity(alert.diff.get("items", []))


async def list_alerts(
    session: AsyncSession,
    *,
    status: str | None,
    entity_id: uuid.UUID | None,
    limit: int,
    offset: int = 0,
    severity: str | None = None,
) -> tuple[list[MonitoringAlert], int]:
    """Süzgece uyan alarmların bir sayfası ve süzgecin toplamı."""
    query = select(MonitoringAlert)
    if status:
        query = query.where(MonitoringAlert.status == status)
    if severity:
        query = query.where(MonitoringAlert.severity == severity)
    if entity_id:
        query = query.where(MonitoringAlert.entity_id == entity_id)
    total = await session.scalar(select(func.count()).select_from(query.subquery()))
    query = query.order_by(MonitoringAlert.created_at.desc(), MonitoringAlert.id)
    return list(await session.scalars(query.limit(limit).offset(offset))), int(total or 0)


async def count_open(session: AsyncSession) -> int:
    return int(
        await session.scalar(
            select(func.count())
            .select_from(MonitoringAlert)
            .where(MonitoringAlert.status == AlertStatus.OPEN.value)
        )
        or 0
    )


async def acknowledge(
    session: AsyncSession,
    alert: MonitoringAlert,
    *,
    tenant_id: uuid.UUID,
    note: str,
    actor_user_id: uuid.UUID,
    actor_role: str | None,
) -> MonitoringAlert:
    if alert.status == AlertStatus.ACKNOWLEDGED.value:
        return alert
    alert.status = AlertStatus.ACKNOWLEDGED.value
    alert.acknowledged_by_user_id = actor_user_id
    alert.acknowledged_at = datetime.now(UTC)
    alert.acknowledge_note = note
    await session.flush()
    await audit_service.record_event(
        session,
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=AuditAction.MONITORING_ACK,
        object_type="monitoring_alert",
        object_id=str(alert.id),
        payload={"note": note},
    )
    return alert
