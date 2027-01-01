"""Tarama akışı: normalize → yente ile eşleştir → kalıcılaştır → denetle (E1.3).

Akışın değişmezleri:

- **Her koşu bir denetim olayı yazar** (Invariant 2), başarısız koşu dahil. "Tarayamadık"
  bilgisi, "temiz çıktı" bilgisinden farklıdır ve izde ayrı görünmelidir.
- **Hiçbir aday silinmez.** Eşik bandının otomatik elediği adaylar da saklanır; dosya
  raporu (E1.5) "gerekçesiyle elenen eşleşmeler"i göstermek zorundadır.
- **Otomatik onay yoktur.** Yüksek skorlu aday bile ``pending`` kalır, yalnız
  ``flagged`` olur; onay bir insan kararıdır (Ürün Planı §3.3: karar desteği).
- **Provenans koşu anında dondurulur:** veri kümesi sürümleri ve eşikler ``screening``
  satırına yazılır. Sonradan eşik değişirse eski koşu yeniden yorumlanmaz.
- **Motor hatası sessizce 'temiz' olmaz:** yente erişilemezse koşu ``failed`` durumuyla
  kalıcılaşır ve öyle raporlanır.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import ColumnElement, case, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, aliased

from aegis_core.logging import get_logger
from aegis_core.models import (
    AuditAction,
    MatchCandidate,
    SanctionsDataset,
    Screening,
    ScreeningStatus,
    SubjectRole,
)
from aegis_core.retention import retention_deadline
from aegis_core.screening.decisions import (
    OUTCOME_FAILED,
    OUTCOME_OK,
    OUTCOME_TRUNCATED,
    candidate_identity,
    identities_by_key,
    load_decisions,
)
from aegis_core.screening.normalization import SubjectType, name_variants, normalize_name
from aegis_core.screening.thresholds import (
    MatchDecision,
    ScreeningThresholds,
)
from aegis_core.screening.topics import has_pep_topic, has_sanction_topic
from aegis_core.screening.yente import (
    SCHEMA_COMPANY,
    SCHEMA_PERSON,
    MatchQuery,
    MatchResults,
    SyncYenteClient,
    YenteClient,
    YenteError,
    YenteMatch,
)
from aegis_core.services import audit as audit_service

logger = get_logger("aegis.screening.service")

# Bir koşuda taranabilecek azami özne sayısı (şirket + yöneticiler/UBO'lar).
MAX_SUBJECTS_PER_RUN = 50
# Özne başına yente'den istenen azami aday sayısı.
DEFAULT_CANDIDATE_LIMIT = 10
# Karar bandındaki adaylar sınıra sığmazsa özne bir kez bu sınırla yeniden sorulur.
WIDE_CANDIDATE_LIMIT = 100
# Tek yente isteğindeki azami sorgu; daha kalabalık dosya parça parça sorulur.
QUERIES_PER_REQUEST = 50
# Kütükten okunan dosyada (şirket + bütün bağlı kişiler) azami özne.
MAX_ENTITY_SUBJECTS = 500


class ScreeningInputError(ValueError):
    """Tarama girdisi geçersiz (boş ad, çok fazla özne …)."""


@dataclass(frozen=True)
class ScreeningSubject:
    """Taranacak tek bir özne (şirketin kendisi, bir yöneticisi ya da bir UBO'su)."""

    name: str
    subject_type: SubjectType = SubjectType.COMPANY
    role: SubjectRole = SubjectRole.SELF
    country: str | None = None
    identifiers: dict[str, str] = field(default_factory=dict)
    """FtM özellik adı → değer (``taxNumber``, ``registrationNumber``, ``idNumber``)."""

    entity_id: uuid.UUID | None = None
    """Öznenin kütükteki kaydı; aynı adlı iki kişiyi ayırır (``screening.decisions``)."""


@dataclass(frozen=True)
class ScreeningSummary:
    """Bir koşunun karar dağılımı — risk özetinin (E1.5) girdisi."""

    total: int
    pending: int
    confirmed: int
    dismissed: int
    flagged: int
    sanction_hits: int
    pep_hits: int
    flagged_pending: int = 0
    """Yüksek skorlu VE hâlâ karar bekleyen aday sayısı. ``flagged`` karar sonrası da
    sayılır (koşunun ham sonucu); "acil inceleme" uyarısı bununla verilmelidir, aksi hâlde
    analistin gerekçeyle elediği aday uyarıyı sonsuza dek açık tutar."""

    @property
    def needs_review(self) -> bool:
        """İnsan incelemesi bekleyen aday var mı."""
        return self.pending > 0


def _schema_for(subject_type: SubjectType) -> str:
    return SCHEMA_PERSON if subject_type is SubjectType.PERSON else SCHEMA_COMPANY


def _build_queries(
    subjects: Sequence[ScreeningSubject],
) -> tuple[list[MatchQuery], list[dict[str, Any]]]:
    """Öznelerden yente sorgularını ve kalıcılaşacak özne anlık görüntülerini üretir.

    Sorgu anahtarı (``s0``, ``s1`` …) yanıtı özneye geri bağlar; aynı anahtar aday
    satırlarına da yazılır, böylece "bu eşleşme hangi kişiden geldi" sorusu cevaplanır.
    """
    queries: list[MatchQuery] = []
    snapshots: list[dict[str, Any]] = []
    for index, subject in enumerate(subjects):
        normalized = normalize_name(subject.name, subject.subject_type)
        if normalized.is_empty:
            raise ScreeningInputError(
                f"'{subject.name}' normalizasyondan sonra boşaldı — taranacak ad yok."
            )
        key = f"s{index}"
        queries.append(
            MatchQuery(
                key=key,
                schema=_schema_for(subject.subject_type),
                names=name_variants(normalized),
                country=subject.country,
                identifiers=dict(subject.identifiers),
            )
        )
        snapshots.append(
            {
                "key": key,
                "name": subject.name,
                "normalized": normalized.canonical,
                "ascii": normalized.ascii,
                "stripped": list(normalized.stripped),
                "type": subject.subject_type.value,
                "role": subject.role.value,
                "country": subject.country,
                "identifiers": dict(subject.identifiers),
                "entity_id": str(subject.entity_id) if subject.entity_id else None,
            }
        )
    return queries, snapshots


def _validate_subjects(subjects: Sequence[ScreeningSubject], *, limit: int) -> None:
    if not subjects:
        raise ScreeningInputError("En az bir özne gereklidir.")
    if len(subjects) > limit:
        raise ScreeningInputError(
            f"Tek koşuda en fazla {limit} özne taranabilir (verilen: {len(subjects)})."
        )
    for subject in subjects:
        if not subject.name.strip():
            raise ScreeningInputError("Özne adı boş olamaz.")


def _candidate_from_match(
    *,
    tenant_id: uuid.UUID,
    screening_id: uuid.UUID,
    snapshot: dict[str, Any],
    match: YenteMatch,
    thresholds: ScreeningThresholds,
) -> MatchCandidate:
    """Bir yente adayını, eşik bandının verdiği başlangıç kararıyla satıra çevirir."""
    disposition = thresholds.disposition(match.score)
    return MatchCandidate(
        tenant_id=tenant_id,
        screening_id=screening_id,
        subject_key=str(snapshot["key"]),
        subject_name=str(snapshot["name"])[:512],
        subject_role=str(snapshot["role"]),
        external_id=match.entity_id[:255],
        caption=match.caption[:512],
        schema_type=match.schema[:64],
        score=match.score,
        engine_matched=match.matched,
        datasets=list(match.datasets),
        topics=list(match.topics),
        countries=list(match.countries),
        features=dict(match.features),
        properties=dict(match.properties),
        source_url=match.source_url[:1024] if match.source_url else None,
        band=disposition.band.value,
        decision=disposition.decision.value,
        decided_automatically=disposition.auto,
        flagged=disposition.flagged,
        review_note=("Eşik altında otomatik elendi." if disposition.auto else None),
        reviewed_at=datetime.now(UTC) if disposition.auto else None,
    )


async def load_dataset_versions(session: AsyncSession) -> dict[str, Any]:
    """Kayıtlı veri kümesi sürümlerini döndürür (koşuya provenans olarak gömülür).

    Katalog için yente'ye ek bir HTTP çağrısı yapılmaz: günlük senkron job'ı
    ``sanctions_dataset`` tablosunu zaten günceller. Bu, senkron yolun gecikmesini
    (NFR: < 30 sn) motorun katalog cevabına bağımlı olmaktan kurtarır.
    """
    rows = list(await session.scalars(select(SanctionsDataset)))
    return {
        row.name: {
            "version": row.version,
            "last_export_at": row.last_export_at.isoformat() if row.last_export_at else None,
            "entity_count": row.entity_count,
        }
        for row in rows
    }


async def summarize_screening(session: AsyncSession, screening_id: uuid.UUID) -> ScreeningSummary:
    """Bir koşunun karar dağılımını hesaplar (RLS ile kiracıya sınırlı)."""
    rows = list(
        await session.execute(
            select(
                MatchCandidate.decision,
                MatchCandidate.flagged,
                MatchCandidate.topics,
            ).where(MatchCandidate.screening_id == screening_id)
        )
    )
    counts = {decision.value: 0 for decision in MatchDecision}
    flagged = 0
    flagged_pending = 0
    sanction_hits = 0
    pep_hits = 0
    for decision, is_flagged, topics in rows:
        counts[decision] = counts.get(decision, 0) + 1
        if is_flagged:
            flagged += 1
            if decision == MatchDecision.PENDING.value:
                flagged_pending += 1
        topic_list = topics if isinstance(topics, list) else []
        # Yüklemler ``screening.topics``tan gelir: ekrandaki sayaç ile rapordaki risk
        # kuralı aynı tanımı kullanmak zorundadır (bkz. o modülün başlığı).
        if decision != MatchDecision.DISMISSED.value:
            if has_sanction_topic(topic_list):
                sanction_hits += 1
            if has_pep_topic(topic_list):
                pep_hits += 1
    return ScreeningSummary(
        total=len(rows),
        pending=counts.get(MatchDecision.PENDING.value, 0),
        confirmed=counts.get(MatchDecision.CONFIRMED.value, 0),
        dismissed=counts.get(MatchDecision.DISMISSED.value, 0),
        flagged=flagged,
        sanction_hits=sanction_hits,
        pep_hits=pep_hits,
        flagged_pending=flagged_pending,
    )


async def create_screening(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    subjects: Sequence[ScreeningSubject],
    thresholds: ScreeningThresholds,
    dataset: str,
    algorithm: str,
    requested_by_user_id: uuid.UUID | None = None,
    entity_id: uuid.UUID | None = None,
    retention_years: int = 5,
    status: ScreeningStatus = ScreeningStatus.RUNNING,
    max_subjects: int = MAX_SUBJECTS_PER_RUN,
) -> tuple[Screening, list[MatchQuery], list[dict[str, Any]]]:
    """Tarama satırını (henüz sonuçsuz) oluşturur ve sorguları hazırlar.

    Koşunun kendisi başarısız olsa bile kayıt kalır — "ne zaman neyi taramaya çalıştık"
    denetim izinin parçasıdır.
    """
    _validate_subjects(subjects, limit=max_subjects)
    queries, snapshots = _build_queries(subjects)
    primary = subjects[0]
    primary_snapshot = snapshots[0]

    screening = Screening(
        tenant_id=tenant_id,
        subject_type=primary.subject_type.value,
        subject_name=primary.name[:512],
        subject_normalized=str(primary_snapshot["normalized"])[:512],
        subject_country=primary.country,
        subjects=snapshots,
        entity_id=entity_id,
        dataset=dataset,
        dataset_versions=await load_dataset_versions(session),
        algorithm=algorithm,
        thresholds=thresholds.to_mapping(),
        status=status.value,
        requested_by_user_id=requested_by_user_id,
        started_at=datetime.now(UTC),
        retention_until=retention_deadline(retention_years),
    )
    session.add(screening)
    await session.flush()
    return screening, queries, snapshots


@dataclass(frozen=True)
class MatchOutcome:
    """Motorun cevabı: adaylar + sonucu eksik kalan özneler."""

    results: dict[str, list[YenteMatch]]
    errors: dict[str, str] = field(default_factory=dict)
    truncated: frozenset[str] = frozenset()


async def match_subjects(
    client: YenteClient,
    queries: Sequence[MatchQuery],
    *,
    thresholds: ScreeningThresholds,
    limit: int,
) -> MatchOutcome:
    """Özneleri parça parça sorar; sınıra takılan özneyi daha geniş sınırla yeniden sorar.

    Aday listesi sınırda kesilirse en önemli bilgi "gösterilmeyen aday var mı"dır. Kesilen kısım
    otomatik eleme bandındaysa kayıp yoktur; karar bandındaysa özne geniş sınırla yeniden
    sorulur, yine sığmazsa ``truncated`` işaretlenir.
    """

    async def ask(batch: Sequence[MatchQuery], size: int) -> MatchResults:
        return await client.match(
            batch,
            cutoff=thresholds.candidate_cutoff,
            threshold=thresholds.auto_flag_at,
            limit=size + 1,  # bir fazlası: listenin kesilip kesilmediği anlaşılsın
        )

    def cut(matches: Sequence[YenteMatch], size: int) -> bool:
        return len(matches) > size and matches[size].score >= thresholds.auto_dismiss_below

    results: dict[str, list[YenteMatch]] = {}
    errors: dict[str, str] = {}
    truncated: set[str] = set()
    for start in range(0, len(queries), QUERIES_PER_REQUEST):
        batch = queries[start : start + QUERIES_PER_REQUEST]
        found = await ask(batch, limit)
        results.update(found)
        errors.update(found.errors)
        crowded = [q for q in batch if cut(found.get(q.key, []), limit)]
        if not crowded:
            continue
        try:
            wide = await ask(crowded, WIDE_CANDIDATE_LIMIT)
        except YenteError as exc:
            logger.warning("yente_genis_sorgu_hatasi", error=str(exc))
            truncated.update(q.key for q in crowded)
            continue
        for query in crowded:
            if query.key in wide.errors:
                truncated.add(query.key)
                continue
            results[query.key] = wide[query.key]
            if cut(wide[query.key], WIDE_CANDIDATE_LIMIT):
                truncated.add(query.key)

    for key, matches in results.items():
        in_band = sum(1 for m in matches if m.score >= thresholds.auto_dismiss_below)
        results[key] = matches[: max(limit, min(in_band, WIDE_CANDIDATE_LIMIT))]
    return MatchOutcome(results, errors, frozenset(truncated))


def _apply_outcome(
    snapshots: Sequence[dict[str, Any]], outcome: MatchOutcome | None, error: str | None
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    """Her öznenin sonucunu anlık görüntüye işler; (görüntüler, taranamayanlar, kesilenler)."""
    updated: list[dict[str, Any]] = []
    failed: list[str] = []
    truncated: list[str] = []
    for snapshot in snapshots:
        key = str(snapshot["key"])
        state, reason = OUTCOME_OK, None
        if outcome is None:
            state, reason = OUTCOME_FAILED, error
        elif key in outcome.errors or key not in outcome.results:
            state = OUTCOME_FAILED
            reason = outcome.errors.get(key, "Bu özne motora gönderilemedi.")
        elif key in outcome.truncated:
            state = OUTCOME_TRUNCATED
            reason = f"{WIDE_CANDIDATE_LIMIT} adaydan fazlası var; tamamı gösterilemedi."
        if state == OUTCOME_FAILED:
            failed.append(str(snapshot["name"]))
        elif state == OUTCOME_TRUNCATED:
            truncated.append(str(snapshot["name"]))
        updated.append({**snapshot, "outcome": state, "outcome_reason": reason})
    return updated, failed, truncated


async def _carry_decisions(
    session: AsyncSession,
    screening: Screening,
    snapshots: Sequence[dict[str, Any]],
    candidates: Sequence[MatchCandidate],
) -> int:
    """Aynı özne ve aynı liste kaydı için verilmiş insan kararını yeni satıra taşır."""
    if screening.entity_id is None or not candidates:
        return 0
    book = await load_decisions(session, screening.entity_id)
    by_key = identities_by_key(snapshots)
    carried = 0
    for candidate in candidates:
        previous = book.find(candidate_identity(candidate, by_key), candidate.external_id)
        if previous is None or not previous.applies_to(candidate.topics):
            continue
        source = previous.candidate
        candidate.decision = source.decision
        candidate.decided_automatically = False
        candidate.reviewed_by_user_id = source.reviewed_by_user_id
        candidate.reviewed_at = source.reviewed_at
        candidate.review_note = source.review_note
        candidate.carried_from_id = source.id
        carried += 1
    return carried


async def _finalize(
    session: AsyncSession,
    screening: Screening,
    *,
    outcome: MatchOutcome | None,
    snapshots: Sequence[dict[str, Any]],
    thresholds: ScreeningThresholds,
    started_monotonic: float,
    actor_role: str | None = None,
    error: str | None = None,
) -> Screening:
    """Sonuçları kalıcılaştırır, koşuyu kapatır ve denetim olayını yazar."""
    snapshots, failed, truncated = _apply_outcome(snapshots, outcome, error)
    screening.subjects = snapshots
    candidates: list[MatchCandidate] = []
    if outcome is not None:
        by_key = {str(snapshot["key"]): snapshot for snapshot in snapshots}
        for key, matches in outcome.results.items():
            snapshot = by_key.get(key)
            if snapshot is None:
                # Motor tanımadığımız bir anahtar döndürdü: yut ama izle.
                logger.warning("yente_bilinmeyen_sorgu_anahtari", key=key)
                continue
            seen: set[str] = set()
            for match in matches:
                if match.entity_id in seen:
                    continue
                seen.add(match.entity_id)
                candidates.append(
                    _candidate_from_match(
                        tenant_id=screening.tenant_id,
                        screening_id=screening.id,
                        snapshot=snapshot,
                        match=match,
                        thresholds=thresholds,
                    )
                )
    carried = await _carry_decisions(session, screening, snapshots, candidates)
    session.add_all(candidates)
    candidate_count = len(candidates)

    # Denetim izi değiştirilemez: hata özetine kişi adı yazılmaz, sayı yazılır.
    audit_error = error
    if error is None and failed:
        audit_error = f"Kısmi sonuç: {len(snapshots)} öznenin {len(failed)} tanesi taranamadı."
        names = ", ".join(f"“{name}”" for name in failed[:5])
        more = f" ve {len(failed) - 5} kişi daha" if len(failed) > 5 else ""
        error = f"{audit_error} Taranamayan: {names}{more}. Bulunan adaylar korundu."

    screening.candidate_count = candidate_count
    screening.completed_at = datetime.now(UTC)
    screening.duration_ms = int((time.monotonic() - started_monotonic) * 1000)
    screening.status = ScreeningStatus.FAILED.value if error else ScreeningStatus.COMPLETED.value
    screening.error = error
    await session.flush()

    summary = await summarize_screening(session, screening.id)
    await audit_service.record_event(
        session,
        tenant_id=screening.tenant_id,
        actor_user_id=screening.requested_by_user_id,
        actor_role=actor_role,
        action=AuditAction.SCREENING_RUN,
        object_type="screening",
        object_id=str(screening.id),
        source_ref=f"yente:{screening.dataset}",
        payload={
            "status": screening.status,
            "subject_count": len(snapshots),
            "subject": screening.subject_normalized,
            "candidate_count": candidate_count,
            "pending": summary.pending,
            "dismissed": summary.dismissed,
            "flagged": summary.flagged,
            "sanction_hits": summary.sanction_hits,
            "pep_hits": summary.pep_hits,
            "duration_ms": screening.duration_ms,
            "algorithm": screening.algorithm,
            "thresholds": screening.thresholds,
            "dataset_versions": screening.dataset_versions,
            "unscreened_count": len(failed),
            "truncated_count": len(truncated),
            "carried_decisions": carried,
            "error": audit_error,
        },
    )
    # E3.4: abone webhook'lara olay (aynı transaction, giden kutusu). Yük kişisel veri taşımaz.
    from aegis_core.webhooks import service as webhook_service

    await webhook_service.emit(
        session,
        tenant_id=screening.tenant_id,
        event="screening.completed",
        data={
            "screening_id": str(screening.id),
            "entity_id": str(screening.entity_id) if screening.entity_id else None,
            "status": screening.status,
            "candidate_count": candidate_count,
            "unscreened_count": len(failed),
            "truncated_count": len(truncated),
            "flagged": summary.flagged,
            "sanction_hits": summary.sanction_hits,
            "pep_hits": summary.pep_hits,
        },
    )
    logger.info(
        "screening_tamamlandi",
        screening_id=str(screening.id),
        status=screening.status,
        candidates=candidate_count,
        duration_ms=screening.duration_ms,
    )
    return screening


async def run_screening(
    session: AsyncSession,
    client: YenteClient,
    *,
    tenant_id: uuid.UUID,
    subjects: Sequence[ScreeningSubject],
    thresholds: ScreeningThresholds,
    dataset: str,
    algorithm: str,
    requested_by_user_id: uuid.UUID | None = None,
    requested_by_role: str | None = None,
    entity_id: uuid.UUID | None = None,
    retention_years: int = 5,
    limit: int = DEFAULT_CANDIDATE_LIMIT,
    max_subjects: int = MAX_SUBJECTS_PER_RUN,
) -> Screening:
    """Bir taramayı uçtan uca çalıştırır (senkron yol; NFR < 30 sn).

    Motor hatası istisna olarak dışarı sızmaz: koşu ``failed`` durumuyla kalıcılaşır,
    denetim olayı yazılır ve çağıran duruma bakarak kullanıcıyı uyarır. Böylece
    "tarama denendi ama yapılamadı" bilgisi kaybolmaz.
    """
    started = time.monotonic()
    screening, queries, snapshots = await create_screening(
        session,
        tenant_id=tenant_id,
        subjects=subjects,
        thresholds=thresholds,
        dataset=dataset,
        algorithm=algorithm,
        requested_by_user_id=requested_by_user_id,
        entity_id=entity_id,
        retention_years=retention_years,
        max_subjects=max_subjects,
    )
    try:
        outcome = await match_subjects(client, queries, thresholds=thresholds, limit=limit)
    except YenteError as exc:
        logger.error("screening_motor_hatasi", screening_id=str(screening.id), error=str(exc))
        return await _finalize(
            session,
            screening,
            outcome=None,
            snapshots=snapshots,
            thresholds=thresholds,
            started_monotonic=started,
            actor_role=requested_by_role,
            error=str(exc),
        )
    return await _finalize(
        session,
        screening,
        outcome=outcome,
        snapshots=snapshots,
        thresholds=thresholds,
        started_monotonic=started,
        actor_role=requested_by_role,
        error=None,
    )


def queries_from_snapshots(
    snapshots: Sequence[dict[str, Any]],
    identifiers: dict[str, dict[str, str]] | None = None,
) -> list[MatchQuery]:
    """Kalıcılaşmış özne anlık görüntülerinden yente sorgularını yeniden kurar.

    Kuyruğa alınmış (derin) koşular içindir: worker, taramanın kaydedilmiş öznelerini
    okur. Kimlik numaraları veritabanında **maskeli** durduğundan, gerçek değerler
    göreve mesajla geçirilir ve burada ``identifiers`` ile geri bağlanır.
    """
    supplied = identifiers or {}
    queries: list[MatchQuery] = []
    for snapshot in snapshots:
        key = str(snapshot["key"])
        subject_type = SubjectType(str(snapshot.get("type", SubjectType.COMPANY.value)))
        normalized = normalize_name(str(snapshot["name"]), subject_type)
        if normalized.is_empty:
            continue
        country = snapshot.get("country")
        queries.append(
            MatchQuery(
                key=key,
                schema=_schema_for(subject_type),
                names=name_variants(normalized),
                country=str(country) if country else None,
                identifiers=supplied.get(key, {}),
            )
        )
    return queries


async def run_existing_screening(
    session: AsyncSession,
    client: YenteClient,
    screening: Screening,
    *,
    identifiers: dict[str, dict[str, str]] | None = None,
    actor_role: str | None = None,
    limit: int = DEFAULT_CANDIDATE_LIMIT,
) -> Screening:
    """Kuyruğa alınmış bir taramayı çalıştırır (derin koşu, Celery worker'ından).

    Eşikler ve veri kümesi, koşu **oluşturulduğu andaki** hâliyle kullanılır: kayıt
    zaten o anlık görüntüyü taşır, arada eşik değişse bile koşu tutarlı kalır.
    """
    started = time.monotonic()
    thresholds = ScreeningThresholds.from_mapping(dict(screening.thresholds))
    snapshots = list(screening.subjects)
    queries = queries_from_snapshots(snapshots, identifiers)

    screening.status = ScreeningStatus.RUNNING.value
    screening.started_at = datetime.now(UTC)
    await session.flush()

    try:
        outcome = await match_subjects(client, queries, thresholds=thresholds, limit=limit)
    except YenteError as exc:
        logger.error("derin_tarama_motor_hatasi", screening_id=str(screening.id), error=str(exc))
        return await _finalize(
            session,
            screening,
            outcome=None,
            snapshots=snapshots,
            thresholds=thresholds,
            started_monotonic=started,
            actor_role=actor_role,
            error=str(exc),
        )
    return await _finalize(
        session,
        screening,
        outcome=outcome,
        snapshots=snapshots,
        thresholds=thresholds,
        started_monotonic=started,
        actor_role=actor_role,
        error=None,
    )


async def fail_screening(
    session: AsyncSession, screening: Screening, *, error: str, actor_role: str | None = None
) -> Screening:
    """Hiç koşamayan taramayı kapatır: kayıt "sırada" beklemez, sonuçsuz olduğu görünür."""
    return await _finalize(
        session,
        screening,
        outcome=None,
        snapshots=list(screening.subjects),
        thresholds=ScreeningThresholds.from_mapping(dict(screening.thresholds)),
        started_monotonic=time.monotonic(),
        actor_role=actor_role,
        error=error,
    )


async def fail_stuck_screenings(session: AsyncSession, *, older_than: datetime) -> int:
    """İşçisi kaybolmuş koşuları kapatır (kiracı oturumunda çağrılır); kapatılan sayısı."""
    stuck = list(
        await session.scalars(
            select(Screening)
            .where(
                Screening.status.in_([ScreeningStatus.QUEUED.value, ScreeningStatus.RUNNING.value]),
                Screening.created_at < older_than,
            )
            .with_for_update(skip_locked=True)
        )
    )
    for screening in stuck:
        await fail_screening(
            session,
            screening,
            error="Tarama kuyrukta kaldı ve koşmadı; yeniden başlatın.",
            actor_role="worker",
        )
    return len(stuck)


async def get_screening(session: AsyncSession, screening_id: uuid.UUID) -> Screening | None:
    """Tek bir taramayı adaylarıyla döndürür (RLS ile kiracıya sınırlı)."""
    screening: Screening | None = await session.scalar(
        select(Screening).where(Screening.id == screening_id)
    )
    return screening


def _of_entity(entity_id: uuid.UUID | None) -> list[ColumnElement[bool]]:
    """Tek kütük kaydına indiren koşul; kayıt verilmezse koşul yoktur."""
    return [] if entity_id is None else [Screening.entity_id == entity_id]


async def list_screenings(
    session: AsyncSession, *, limit: int = 50, offset: int = 0, entity_id: uuid.UUID | None = None
) -> list[Screening]:
    """Kiracının taramalarını en yeniden eskiye listeler."""
    result = await session.scalars(
        select(Screening)
        .where(*_of_entity(entity_id))
        .order_by(Screening.created_at.desc(), Screening.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result)


async def count_screenings(session: AsyncSession, *, entity_id: uuid.UUID | None = None) -> int:
    """Kiracının toplam tarama sayısı (sayfalama için)."""
    total = await session.scalar(
        select(func.count()).select_from(Screening).where(*_of_entity(entity_id))
    )
    return int(total or 0)


# Yerini daha yeni bir koşuya bırakmamış koşular. Yalnız **tamamlanmış** ve eski koşunun
# öznelerinin **hepsini** kapsayan bir koşu eskiyi geçersiz kılar: başarısız ya da daha az
# kişiyle yapılan yeni koşu, bekleyen bir eşleşmeyi görünmez yapamaz.
_COVERS_ALL_SUBJECTS = """
    NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(s.subjects) AS o
        WHERE NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(n.subjects) AS m
            WHERE m->>'normalized' = o->>'normalized' AND m->>'type' = o->>'type'
        )
    )
"""
_CURRENT_RUNS = text(
    f"""
    s.status IN ('completed', 'failed')
    AND NOT EXISTS (
        SELECT 1 FROM screening AS n
        WHERE n.entity_id = s.entity_id AND n.status = 'completed'
          AND (n.created_at, n.id) > (s.created_at, s.id) AND {_COVERS_ALL_SUBJECTS}
    )
    AND NOT EXISTS (
        SELECT 1 FROM screening AS n
        WHERE s.entity_id IS NULL AND n.entity_id IS NULL AND n.status = 'completed'
          AND n.subject_normalized = s.subject_normalized AND n.subject_type = s.subject_type
          AND n.subjects->0->'identifiers' IS NOT DISTINCT FROM s.subjects->0->'identifiers'
          AND (n.created_at, n.id) > (s.created_at, s.id) AND {_COVERS_ALL_SUBJECTS}
    )
    """  # noqa: S608 — sabit metin; kullanıcı girdisi içermez
)


@dataclass(frozen=True)
class ScreeningOverview:
    """Kiracının bütün güncel koşularından türeyen iş sayaçları."""

    failed: int
    pending: int
    confirmed: int
    queue_total: int


def _current_runs() -> Any:
    """Güncel koşular ve karar dağılımları (alt sorgu)."""
    run = aliased(Screening, name="s")

    def count_if(condition: Any) -> Any:
        return func.coalesce(func.sum(case((condition, 1), else_=0)), 0)

    is_pending = MatchCandidate.decision == MatchDecision.PENDING.value
    return (
        select(
            run.id,
            run.created_at,
            (run.status == ScreeningStatus.FAILED.value).label("failed"),
            count_if(is_pending).label("pending"),
            count_if(is_pending & MatchCandidate.flagged).label("flagged_pending"),
            count_if(MatchCandidate.decision == MatchDecision.CONFIRMED.value).label("confirmed"),
        )
        .select_from(run)
        .outerjoin(MatchCandidate, MatchCandidate.screening_id == run.id)
        .where(_CURRENT_RUNS)
        .group_by(run.id, run.created_at, run.status)
        .subquery()
    )


async def screening_overview(session: AsyncSession) -> ScreeningOverview:
    """Panelin sayaçları: sayfa sınırına takılmaz, yerini yenisine bırakan koşuyu saymaz."""
    runs = _current_runs()
    row = (
        await session.execute(
            select(
                func.count().filter(runs.c.failed),
                func.coalesce(func.sum(runs.c.pending), 0),
                func.coalesce(func.sum(runs.c.confirmed), 0),
                func.count().filter(runs.c.failed | (runs.c.pending > 0)),
            )
        )
    ).one()
    return ScreeningOverview(
        failed=int(row[0]), pending=int(row[1]), confirmed=int(row[2]), queue_total=int(row[3])
    )


@dataclass(frozen=True)
class DailyActivity:
    """Bir günde başlatılan koşular."""

    day: date
    total: int
    failed: int


async def daily_activity(session: AsyncSession, *, days: int) -> list[DailyActivity]:
    """Son ``days`` günün (bugün dahil, Türkiye saati) koşu sayısı; koşusuz gün sıfırla döner."""
    rows = await session.execute(
        text(
            """
            WITH gun AS (
                SELECT ((now() AT TIME ZONE 'Europe/Istanbul')::date - g) AS day
                FROM generate_series(0, CAST(:days AS integer) - 1) AS g
            )
            SELECT gun.day, count(s.id) AS total,
                   count(s.id) FILTER (WHERE s.status = 'failed') AS failed
            FROM gun LEFT JOIN screening AS s
              ON s.created_at >= (gun.day::timestamp AT TIME ZONE 'Europe/Istanbul')
             AND s.created_at < ((gun.day + 1)::timestamp AT TIME ZONE 'Europe/Istanbul')
            GROUP BY gun.day ORDER BY gun.day
            """
        ),
        {"days": days},
    )
    return [DailyActivity(day=r.day, total=int(r.total), failed=int(r.failed)) for r in rows]


_ENTITY_STATES = text(
    f"""
    WITH guncel AS (
        SELECT s.id, s.entity_id, s.status, s.subjects FROM screening AS s WHERE {_CURRENT_RUNS}
    ),
    -- Kaydın kendi dosyası: bütün özneleri ve adaylarıyla.
    dosya AS (
        SELECT g.entity_id AS entity_id, g.status = 'failed' OR EXISTS (
                   SELECT 1 FROM jsonb_array_elements(g.subjects) AS o
                   WHERE o->>'outcome' IN ('failed', 'truncated')
               ) AS eksik, m.decision
        FROM guncel AS g LEFT JOIN match_candidate AS m ON m.screening_id = g.id
        WHERE g.entity_id IS NOT NULL
    ),
    -- Başka bir dosyada ilgili kişi/ortak olarak taranmış kayıt: yalnız kendi öznesi.
    ozne AS (
        SELECT CAST(o->>'entity_id' AS uuid) AS entity_id,
               COALESCE(o->>'outcome', 'failed') <> 'ok' AS eksik, m.decision
        FROM guncel AS g CROSS JOIN LATERAL jsonb_array_elements(g.subjects) AS o
        LEFT JOIN match_candidate AS m ON m.screening_id = g.id AND m.subject_key = o->>'key'
        WHERE o->>'entity_id' IS NOT NULL
    ),
    durum AS (
        SELECT e.id,
            CASE
                WHEN count(b.entity_id) = 0 THEN 'unscreened'
                WHEN bool_or(b.decision = 'confirmed') THEN 'confirmed'
                WHEN bool_or(b.decision = 'pending') THEN 'pending'
                WHEN bool_or(b.eksik) THEN 'no_result'
                WHEN bool_or(b.decision = 'dismissed') THEN 'dismissed'
                ELSE 'clear'
            END AS state
        FROM entity AS e
        LEFT JOIN (SELECT * FROM dosya UNION ALL SELECT * FROM ozne) AS b ON b.entity_id = e.id
        WHERE e.status = 'active' GROUP BY e.id
    )
    SELECT state, count(*) AS n FROM durum GROUP BY state
    """  # noqa: S608 — sabit metin; kullanıcı girdisi içermez
)


async def entity_states(session: AsyncSession) -> dict[str, int]:
    """Etkin kayıtları güncel tarama durumuna göre sayar; en ağır durum kazanır.

    Başarısız, yarım ya da aday listesi kesik tarama ``no_result``tır, hiçbir zaman ``clear``.
    """
    counts = dict.fromkeys(
        ("confirmed", "pending", "no_result", "unscreened", "dismissed", "clear"), 0
    )
    for row in await session.execute(_ENTITY_STATES):
        counts[row.state] = int(row.n)
    return {"total": sum(counts.values()), **counts}


async def list_review_queue(
    session: AsyncSession, *, limit: int = 50, offset: int = 0, entity_id: uuid.UUID | None = None
) -> list[Screening]:
    """İş bekleyen güncel koşular: sonuç vermeyenler, sonra yüksek skorlular, sonra kalanlar."""
    runs = _current_runs()
    result = await session.scalars(
        select(Screening)
        .join(runs, runs.c.id == Screening.id)
        .where(runs.c.failed | (runs.c.pending > 0), *_of_entity(entity_id))
        .order_by(
            runs.c.failed.desc(),
            runs.c.flagged_pending.desc(),
            runs.c.pending.desc(),
            Screening.created_at.desc(),
            Screening.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )
    return list(result)


async def count_review_queue(session: AsyncSession, *, entity_id: uuid.UUID | None = None) -> int:
    """``list_review_queue`` ile aynı süzgecin toplamı (sayfalama için)."""
    runs = _current_runs()
    total = await session.scalar(
        select(func.count())
        .select_from(Screening)
        .join(runs, runs.c.id == Screening.id)
        .where(runs.c.failed | (runs.c.pending > 0), *_of_entity(entity_id))
    )
    return int(total or 0)


async def list_candidates(session: AsyncSession, screening_id: uuid.UUID) -> list[MatchCandidate]:
    """Bir koşunun adaylarını skora göre azalan döndürür (RLS ile kiracıya sınırlı).

    Adaylar ORM ilişkisiyle değil, her zaman bu açık sorguyla çekilir (gerekçe:
    ``models.screening.Screening.candidate_count`` docstring'i).
    """
    result = await session.scalars(
        select(MatchCandidate)
        .where(MatchCandidate.screening_id == screening_id)
        .order_by(MatchCandidate.score.desc())
    )
    return list(result)


async def get_candidate(
    session: AsyncSession, *, screening_id: uuid.UUID, candidate_id: uuid.UUID
) -> MatchCandidate | None:
    """Bir taramaya ait tek aday eşleşmeyi döndürür."""
    candidate: MatchCandidate | None = await session.scalar(
        select(MatchCandidate).where(
            MatchCandidate.id == candidate_id,
            MatchCandidate.screening_id == screening_id,
        )
    )
    return candidate


async def decide_candidate(
    session: AsyncSession,
    candidate: MatchCandidate,
    *,
    decision: MatchDecision,
    actor_user_id: uuid.UUID,
    actor_role: str,
    note: str | None = None,
) -> MatchCandidate:
    """Bir adayı onaylar ya da eler (HITL) ve denetim olayını yazar.

    Karar geri alınabilir (yeniden ``pending``e çekilemez ama diğer yöne çevrilebilir);
    her değişiklik yeni bir denetim olayı üretir, önceki karar izde kalır.
    """
    if decision is MatchDecision.PENDING:
        raise ValueError("Karar 'pending' olamaz; onaylayın ya da eleyin.")
    if decision is MatchDecision.DISMISSED and not (note or "").strip():
        # MASAK denetiminde "neden elendi" cevapsız kalamaz.
        raise ValueError("Eleme kararı için gerekçe zorunludur.")

    previous = candidate.decision
    candidate.decision = decision.value
    candidate.decided_automatically = False
    candidate.reviewed_by_user_id = actor_user_id
    candidate.reviewed_at = datetime.now(UTC)
    candidate.review_note = note
    candidate.carried_from_id = None  # artık bu koşuda verilmiş bir karardır
    await session.flush()

    action = (
        AuditAction.MATCH_CONFIRM
        if decision is MatchDecision.CONFIRMED
        else AuditAction.MATCH_DISMISS
    )
    await audit_service.record_event(
        session,
        tenant_id=candidate.tenant_id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        object_type="match_candidate",
        object_id=str(candidate.id),
        source_ref=candidate.source_url,
        payload={
            "screening_id": str(candidate.screening_id),
            "external_id": candidate.external_id,
            "caption": candidate.caption,
            "score": candidate.score,
            "band": candidate.band,
            "previous_decision": previous,
            "decision": candidate.decision,
            "note": note,
            "topics": candidate.topics,
        },
    )
    return candidate


def refresh_dataset_state_sync(session: Session, client: SyncYenteClient) -> list[SanctionsDataset]:
    """Katalogdan veri kümesi durumlarını okuyup ``sanctions_dataset``'i günceller.

    Celery worker'ından (senkron oturum) çağrılır. Tablo kiracıdan bağımsızdır; RLS
    bağlamı gerektirmez.
    """
    checked_at = datetime.now(UTC)
    updated: list[SanctionsDataset] = []
    for info in client.catalog():
        row = session.get(SanctionsDataset, info.name)
        if row is None:
            row = SanctionsDataset(name=info.name, checked_at=checked_at)
            session.add(row)
        row.title = info.title
        row.version = info.version
        row.last_export_at = info.last_export
        row.entity_count = info.entity_count
        row.checked_at = checked_at
        updated.append(row)
    session.flush()
    return updated
