"""/api/v1/screenings — yaptırım/PEP taraması ve eşleşme incelemesi (E1.3).

Yetkilendirme:

- **Tarama çalıştırma / görüntüleme:** owner · compliance_officer · analyst.
  Salt-okunur denetçi (auditor) yalnız görüntüler.
- **Eşleşme kararı (onay/eleme):** owner · compliance_officer. Analist dosyayı hazırlar,
  kararı uyumdan sorumlu rol verir; bu ayrım MASAK denetiminde "kim karar verdi"
  sorusunun cevabını tekilleştirir.

**PII notu (KVKK).** İstekte gelen kimlik numaraları (TCKN/vergi no) yente sorgusunda
bellekte kullanılır, ancak veritabanına **maskeli** yazılır: ``screening.subjects``
JSONB'si alan-düzeyi şifreleme taşımaz. Kimlik numaralarının şifreli saklanması, varlık
kütüğü geldiğinde (E1.4) ``entity`` tablosunun ``EncryptedString`` kolonlarında olur.

**Başarısız koşu 'temiz' değildir.** yente erişilemezse kayıt ``failed`` durumuyla
oluşur ve 200 yerine 502 döner; kaynak yine de sorgulanabilir, çünkü "taramaya çalıştık
ama yapamadık" bilgisi denetim izinin parçasıdır.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from aegis_api.dependencies import (
    Principal,
    PrincipalDep,
    SettingsDep,
    TenantSessionDep,
    YenteClientDep,
    require_role,
)
from aegis_api.errors import (
    ConflictError,
    NotFoundError,
    QuotaExceededAppError,
    ValidationFailedError,
)
from aegis_api.queue import enqueue_after_commit
from aegis_core.billing import service as billing_service
from aegis_core.config import Settings
from aegis_core.entities import service as entity_service
from aegis_core.models import (
    EntityStatus,
    MatchCandidate,
    Role,
    SanctionsDataset,
    Screening,
    ScreeningStatus,
    SubjectRole,
)
from aegis_core.queueing import TASK_SCREENING_RUN
from aegis_core.screening import service as screening_service
from aegis_core.screening.decisions import identity_of
from aegis_core.screening.entity_run import load_thresholds, subjects_for_entity
from aegis_core.screening.normalization import SubjectType
from aegis_core.screening.service import ScreeningInputError, ScreeningSubject
from aegis_core.screening.thresholds import (
    MatchDecision,
    ScreeningThresholds,
)

router = APIRouter(prefix="/screenings", tags=["screenings"])

RequireScreeningRun = Annotated[
    Principal, Depends(require_role(Role.OWNER, Role.COMPLIANCE_OFFICER, Role.ANALYST))
]
RequireMatchDecision = Annotated[
    Principal, Depends(require_role(Role.OWNER, Role.COMPLIANCE_OFFICER))
]

# İsteğe kabul edilen FtM kimlik özellikleri — serbest özellik enjeksiyonu engellenir.
ALLOWED_IDENTIFIER_PROPERTIES = frozenset(
    {"taxNumber", "registrationNumber", "idNumber", "leiCode", "innCode", "birthDate"}
)


def _mask(value: str) -> str:
    """Kimlik numarasını saklamak için maskeler (son 4 hane görünür).

    Denetim izi "vergi numarasıyla tarandı" diyebilmeli ama numaranın kendisini
    şifresiz tutmamalıdır (KVKK, Invariant 3).
    """
    stripped = value.strip()
    if len(stripped) <= 4:
        return "*" * len(stripped)
    return "*" * (len(stripped) - 4) + stripped[-4:]


# ── Şemalar ──────────────────────────────────────────────────────────────────


class SubjectRequest(BaseModel):
    """Taranacak bir özne (şirket, yönetici ya da gerçek faydalanıcı)."""

    name: str = Field(min_length=1, max_length=512)
    subject_type: Literal["person", "company"] = "company"
    role: Literal["self", "officer", "ubo", "shareholder"] = "self"
    country: str | None = Field(default=None, max_length=8)
    identifiers: dict[str, str] = Field(default_factory=dict)


class ScreeningCreateRequest(BaseModel):
    """Tarama koşusu isteği: birincil özne + (varsa) ilgili kişiler."""

    subject: SubjectRequest
    related_subjects: list[SubjectRequest] = Field(
        default_factory=list, max_length=screening_service.MAX_SUBJECTS_PER_RUN - 1
    )
    entity_id: uuid.UUID | None = None
    """Sonucun bağlanacağı kütük kaydı; birincil öznenin adı kayıtla aynı olmalıdır."""


class MatchCandidateResponse(BaseModel):
    """Bir aday eşleşme — skor, "neden eşleşti" ve karar durumu."""

    id: uuid.UUID
    subject_key: str
    subject_name: str
    subject_role: str
    external_id: str
    caption: str
    schema_type: str
    score: float
    band: str
    decision: str
    decided_automatically: bool
    flagged: bool
    datasets: list[str]
    topics: list[str]
    countries: list[str]
    features: dict[str, Any]
    properties: dict[str, Any]
    source_url: str | None
    review_note: str | None
    reviewed_at: datetime | None
    carried_from_id: uuid.UUID | None
    """Doluysa karar bu koşuda verilmedi; aynı özne ve kayıt için önceki insan kararı taşındı."""


class ScreeningSummaryResponse(BaseModel):
    """Karar dağılımı özeti."""

    total: int
    pending: int
    confirmed: int
    dismissed: int
    flagged: int
    sanction_hits: int
    pep_hits: int
    flagged_pending: int
    """Yüksek skorlu ve hâlâ karar bekleyen aday sayısı ("acil inceleme" uyarısının ölçüsü)."""


class ScreeningResponse(BaseModel):
    """Tarama koşusu (liste görünümü)."""

    id: uuid.UUID
    status: str
    subject_name: str
    subject_normalized: str
    subject_type: str
    subject_country: str | None
    subjects: list[dict[str, Any]]
    dataset: str
    dataset_versions: dict[str, Any]
    algorithm: str
    thresholds: dict[str, Any]
    candidate_count: int
    duration_ms: int | None
    error: str | None
    entity_id: uuid.UUID | None
    created_at: datetime
    completed_at: datetime | None
    summary: ScreeningSummaryResponse


class ScreeningDetailResponse(ScreeningResponse):
    """Tarama koşusu + adayları (detay görünümü)."""

    candidates: list[MatchCandidateResponse]


class ScreeningListResponse(BaseModel):
    """Sayfalanmış tarama listesi."""

    total: int
    items: list[ScreeningResponse]


class ScreeningOverviewResponse(BaseModel):
    """Panel sayaçları: bütün güncel koşulardan (yenisi tamamlanmış eski koşu sayılmaz)."""

    total: int
    failed: int
    pending: int
    confirmed: int
    queue_total: int
    """Sonuç vermeyen ya da karar bekleyen adayı olan güncel koşu sayısı."""


class DailyScreeningCount(BaseModel):
    """Bir günde (Türkiye saati) başlatılan tarama sayısı."""

    day: date
    total: int
    failed: int


class EntityScreeningStates(BaseModel):
    """Etkin kayıtların tarama durumuna göre dağılımı; her kayıt tek kutuda sayılır."""

    total: int
    confirmed: int
    pending: int
    no_result: int
    """Son taraması başarısız, yarım ya da aday listesi kesik: temiz sayılmaz."""
    unscreened: int
    dismissed: int
    clear: int


class ScreeningActivityResponse(BaseModel):
    """Panel grafikleri: günlük tarama ve kayıtların dağılımı."""

    daily: list[DailyScreeningCount]
    entities: EntityScreeningStates


class MatchDecisionRequest(BaseModel):
    """Eşleşme kararı: onayla ya da gerekçesiyle ele."""

    decision: Literal["confirmed", "dismissed"]
    note: str | None = Field(default=None, max_length=2000)


class DatasetStateResponse(BaseModel):
    """Bir yaptırım veri kümesinin tazelik durumu."""

    name: str
    title: str | None
    version: str | None
    last_export_at: datetime | None
    entity_count: int | None
    checked_at: datetime
    age_hours: float | None
    stale: bool


class DatasetFreshnessResponse(BaseModel):
    """Veri tazeliği raporu — bayat veri kümesi varsa ``stale`` işaretlenir."""

    staleness_threshold_hours: int
    any_stale: bool
    datasets: list[DatasetStateResponse]


# ── Dönüştürücüler ───────────────────────────────────────────────────────────


def _candidate_response(candidate: MatchCandidate) -> MatchCandidateResponse:
    return MatchCandidateResponse(
        id=candidate.id,
        subject_key=candidate.subject_key,
        subject_name=candidate.subject_name,
        subject_role=candidate.subject_role,
        external_id=candidate.external_id,
        caption=candidate.caption,
        schema_type=candidate.schema_type,
        score=candidate.score,
        band=candidate.band,
        decision=candidate.decision,
        decided_automatically=candidate.decided_automatically,
        flagged=candidate.flagged,
        datasets=list(candidate.datasets),
        topics=list(candidate.topics),
        countries=list(candidate.countries),
        features=dict(candidate.features),
        properties=dict(candidate.properties),
        source_url=candidate.source_url,
        review_note=candidate.review_note,
        reviewed_at=candidate.reviewed_at,
        carried_from_id=candidate.carried_from_id,
    )


def _screening_response(
    screening: Screening, summary: screening_service.ScreeningSummary
) -> ScreeningResponse:
    return ScreeningResponse(
        id=screening.id,
        status=screening.status,
        subject_name=screening.subject_name,
        subject_normalized=screening.subject_normalized,
        subject_type=screening.subject_type,
        subject_country=screening.subject_country,
        subjects=list(screening.subjects),
        dataset=screening.dataset,
        dataset_versions=dict(screening.dataset_versions),
        algorithm=screening.algorithm,
        thresholds=dict(screening.thresholds),
        candidate_count=screening.candidate_count,
        duration_ms=screening.duration_ms,
        error=screening.error,
        entity_id=screening.entity_id,
        created_at=screening.created_at,
        completed_at=screening.completed_at,
        summary=ScreeningSummaryResponse(
            total=summary.total,
            pending=summary.pending,
            confirmed=summary.confirmed,
            dismissed=summary.dismissed,
            flagged=summary.flagged,
            sanction_hits=summary.sanction_hits,
            pep_hits=summary.pep_hits,
            flagged_pending=summary.flagged_pending,
        ),
    )


def _to_subject(request: SubjectRequest, *, force_self: bool) -> ScreeningSubject:
    """İstek şemasını servis öznesine çevirir (kimlik özellikleri doğrulanır)."""
    unknown = sorted(set(request.identifiers) - ALLOWED_IDENTIFIER_PROPERTIES)
    if unknown:
        raise ValidationFailedError(
            "Tanınmayan kimlik alanı: " + ", ".join(unknown),
            details=[{"allowed": sorted(ALLOWED_IDENTIFIER_PROPERTIES)}],
        )
    return ScreeningSubject(
        name=request.name,
        subject_type=SubjectType(request.subject_type),
        role=SubjectRole.SELF if force_self else SubjectRole(request.role),
        country=request.country,
        identifiers=dict(request.identifiers),
    )


async def _load_thresholds(session: AsyncSession) -> ScreeningThresholds:
    """Kiracının eşik bandı (bkz. ``screening.entity_run.load_thresholds``)."""
    try:
        return await load_thresholds(session)
    except ScreeningInputError as exc:
        raise ValidationFailedError(str(exc)) from exc


async def _require_matching_entity(session: AsyncSession, body: ScreeningCreateRequest) -> None:
    """Sonuç bir varlığın dosyasına yazılacaksa gerçekten o varlık taranmış olmalı.

    Aksi hâlde başka bir adın temiz sonucu bu dosyayı "tarandı" gösterirdi.
    """
    if body.entity_id is None:
        return
    entity = await entity_service.get_entity(session, body.entity_id)
    if entity is None or entity.status != EntityStatus.ACTIVE.value:
        raise NotFoundError("Varlık bulunamadı.")
    if identity_of(entity.name) != identity_of(body.subject.name):
        raise ValidationFailedError(
            f"Taranan ad ile seçilen varlık (“{entity.name}”) aynı değil; "
            "sonuç bu dosyaya yazılamaz."
        )


# ── Uçlar ────────────────────────────────────────────────────────────────────
# NOT: /datasets, /{screening_id}'den ÖNCE tanımlanır (yol çakışmasını önler).


@router.get("/datasets", response_model=DatasetFreshnessResponse)
async def dataset_freshness(
    _principal: PrincipalDep, session: TenantSessionDep, settings: SettingsDep
) -> DatasetFreshnessResponse:
    """Yaptırım veri kümelerinin tazeliğini döndürür (bayatlık > 24 sa işaretlenir).

    Veri bayatsa tarama sonucu "temiz" görünse bile güvenilmezdir; bu uç, arayüzün
    kullanıcıyı uyarabilmesi içindir.
    """
    rows = list(await session.scalars(select(SanctionsDataset).order_by(SanctionsDataset.name)))
    threshold = settings.sanctions_staleness_hours
    items: list[DatasetStateResponse] = []
    any_stale = False
    for row in rows:
        age: float | None = None
        if row.last_export_at is not None:
            elapsed = datetime.now(UTC) - row.last_export_at
            age = elapsed.total_seconds() / 3600
        # Sürümü hiç bilinmeyen küme de bayat sayılır: "bilmiyoruz" ≠ "taze".
        stale = age is None or age > threshold
        any_stale = any_stale or stale
        items.append(
            DatasetStateResponse(
                name=row.name,
                title=row.title,
                version=row.version,
                last_export_at=row.last_export_at,
                entity_count=row.entity_count,
                checked_at=row.checked_at,
                age_hours=age,
                stale=stale,
            )
        )
    return DatasetFreshnessResponse(
        staleness_threshold_hours=threshold,
        # Hiç kayıt yoksa senkron job'ı henüz koşmamıştır → bayat kabul edilir.
        any_stale=any_stale or not items,
        datasets=items,
    )


@router.post("", response_model=ScreeningDetailResponse, status_code=status.HTTP_201_CREATED)
async def run_screening(
    body: ScreeningCreateRequest,
    principal: RequireScreeningRun,
    session: TenantSessionDep,
    settings: SettingsDep,
    yente: YenteClientDep,
    response: Response,
) -> ScreeningDetailResponse:
    """Tarama çalıştırır (senkron yol) ve sonuçları adaylarıyla döndürür.

    Özne sayısı ``screening_sync_subject_limit``i aşarsa istek reddedilir: derin koşu
    Celery'ye aittir (``POST /screenings/deep``), senkron yol NFR'yi korumalıdır.
    """
    await _require_matching_entity(session, body)
    thresholds = await _load_thresholds(session)
    subjects = [_to_subject(body.subject, force_self=True)]
    subjects += [_to_subject(item, force_self=False) for item in body.related_subjects]
    if len(subjects) > settings.screening_sync_subject_limit:
        raise ValidationFailedError(
            f"Senkron tarama en fazla {settings.screening_sync_subject_limit} özne alır; "
            "daha fazlası için derin koşuyu (/screenings/deep) kullanın."
        )
    try:
        await billing_service.require_screening_quota(session, principal.tenant_id, len(subjects))
    except billing_service.QuotaExceededError as exc:
        raise QuotaExceededAppError(
            str(exc), details=[{"used": exc.used, "included": exc.included}]
        ) from exc

    try:
        screening = await screening_service.run_screening(
            session,
            yente,
            tenant_id=principal.tenant_id,
            subjects=subjects,
            thresholds=thresholds,
            dataset=settings.yente_dataset,
            algorithm=settings.yente_algorithm,
            requested_by_user_id=principal.user_id,
            requested_by_role=principal.role.value,
            entity_id=body.entity_id,
            retention_years=settings.document_retention_years,
            limit=settings.screening_candidate_limit,
        )
    except ScreeningInputError as exc:
        raise ValidationFailedError(str(exc)) from exc

    _mask_persisted_identifiers(screening)
    await session.flush()

    summary = await screening_service.summarize_screening(session, screening.id)
    if screening.status == "failed":
        # Kayıt oluştu (denetim izi için) ama tarama YAPILAMADI — 2xx yanıltıcı olurdu.
        response.status_code = status.HTTP_502_BAD_GATEWAY
    candidates = await screening_service.list_candidates(session, screening.id)
    return ScreeningDetailResponse(
        **_screening_response(screening, summary).model_dump(),
        candidates=[_candidate_response(candidate) for candidate in candidates],
    )


def _mask_persisted_identifiers(screening: Screening) -> None:
    """Kalıcılaşan özne anlık görüntüsündeki kimlik numaralarını maskeler (KVKK).

    Sorgu zaten yapıldı; saklanan izde numaranın kendisi değil, hangi tür kimlikle
    tarandığı ve son 4 hanesi kalır.
    """
    masked_subjects: list[dict[str, Any]] = []
    for snapshot in screening.subjects:
        copied = dict(snapshot)
        identifiers = copied.get("identifiers")
        if isinstance(identifiers, dict):
            copied["identifiers"] = {key: _mask(str(value)) for key, value in identifiers.items()}
        masked_subjects.append(copied)
    screening.subjects = masked_subjects


@router.get("/overview", response_model=ScreeningOverviewResponse)
async def get_overview(
    _principal: PrincipalDep, session: TenantSessionDep
) -> ScreeningOverviewResponse:
    """Panelin iş sayaçları; liste sayfa sınırından bağımsızdır."""
    overview = await screening_service.screening_overview(session)
    return ScreeningOverviewResponse(
        total=await screening_service.count_screenings(session),
        failed=overview.failed,
        pending=overview.pending,
        confirmed=overview.confirmed,
        queue_total=overview.queue_total,
    )


@router.get("/activity", response_model=ScreeningActivityResponse)
async def get_activity(
    _principal: PrincipalDep,
    session: TenantSessionDep,
    days: Annotated[int, Query(ge=1, le=90)] = 14,
) -> ScreeningActivityResponse:
    """Son günlerin tarama sayısı ve kayıtların güncel tarama durumu (panel grafikleri)."""
    return ScreeningActivityResponse(
        daily=[
            DailyScreeningCount(day=item.day, total=item.total, failed=item.failed)
            for item in await screening_service.daily_activity(session, days=days)
        ],
        entities=EntityScreeningStates(**await screening_service.entity_states(session)),
    )


@router.get("", response_model=ScreeningListResponse)
async def list_screenings(
    _principal: PrincipalDep,
    session: TenantSessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    needs_action: Annotated[bool, Query()] = False,
    entity_id: Annotated[uuid.UUID | None, Query()] = None,
) -> ScreeningListResponse:
    """Kiracının taramalarını en yeniden eskiye listeler (RLS ile sınırlı).

    ``needs_action`` yalnız iş bekleyenleri en acilden başlayarak döndürür: sonuç vermeyen
    ya da karar bekleyen adayı olan, yerini yeni bir koşuya bırakmamış taramalar.
    ``entity_id`` listeyi ve toplamı tek bir kütük kaydının taramalarına indirir.
    """
    if needs_action:
        screenings = await screening_service.list_review_queue(
            session, limit=limit, offset=offset, entity_id=entity_id
        )
        total = await screening_service.count_review_queue(session, entity_id=entity_id)
    else:
        screenings = await screening_service.list_screenings(
            session, limit=limit, offset=offset, entity_id=entity_id
        )
        total = await screening_service.count_screenings(session, entity_id=entity_id)
    items: list[ScreeningResponse] = []
    for screening in screenings:
        summary = await screening_service.summarize_screening(session, screening.id)
        items.append(_screening_response(screening, summary))
    return ScreeningListResponse(total=total, items=items)


@router.get("/{screening_id}", response_model=ScreeningDetailResponse)
async def get_screening(
    screening_id: uuid.UUID, _principal: PrincipalDep, session: TenantSessionDep
) -> ScreeningDetailResponse:
    """Tek bir taramayı adaylarıyla döndürür."""
    screening = await screening_service.get_screening(session, screening_id)
    if screening is None:
        raise NotFoundError("Tarama bulunamadı.")
    summary = await screening_service.summarize_screening(session, screening.id)
    candidates = await screening_service.list_candidates(session, screening.id)
    return ScreeningDetailResponse(
        **_screening_response(screening, summary).model_dump(),
        candidates=[_candidate_response(candidate) for candidate in candidates],
    )


@router.post(
    "/{screening_id}/candidates/{candidate_id}/decision",
    response_model=MatchCandidateResponse,
)
async def decide_candidate(
    screening_id: uuid.UUID,
    candidate_id: uuid.UUID,
    body: MatchDecisionRequest,
    principal: RequireMatchDecision,
    session: TenantSessionDep,
) -> MatchCandidateResponse:
    """Bir aday eşleşmeyi onaylar ya da gerekçesiyle eler (HITL).

    Her karar tam olarak bir denetim olayı yazar (Invariant 2) ve önceki kararı
    payload'ında taşır; karar değiştirilse bile geçmiş izde durur.
    """
    candidate = await screening_service.get_candidate(
        session, screening_id=screening_id, candidate_id=candidate_id
    )
    if candidate is None:
        raise NotFoundError("Eşleşme adayı bulunamadı.")
    try:
        updated = await screening_service.decide_candidate(
            session,
            candidate,
            decision=MatchDecision(body.decision),
            actor_user_id=principal.user_id,
            actor_role=principal.role.value,
            note=body.note,
        )
    except ValueError as exc:
        raise ValidationFailedError(str(exc)) from exc
    return _candidate_response(updated)


@router.post(
    "/from-entity/{entity_id}",
    response_model=ScreeningDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
async def screen_entity(
    entity_id: uuid.UUID,
    principal: RequireScreeningRun,
    session: TenantSessionDep,
    settings: SettingsDep,
    yente: YenteClientDep,
    response: Response,
) -> ScreeningDetailResponse:
    """Kütükteki bir varlığı **bağlı kişileriyle birlikte** tarar (E1.3 × E1.4).

    ROADMAP E1.3: *"yente match (entity + directors/UBOs)"*. Özneler kütükten okunur:
    şirketin kendisi + ona bağlı yönetici/ortak/UBO kayıtları. Böylece kullanıcı adları
    yeniden yazmaz ve tarama, dosyada kayıtlı olanla birebir aynı kişiler üzerinde koşar.

    Kimlik numaraları kütükte şifrelidir ve buradan yente'ye **gönderilmez**: eşleştirme
    ad üzerinden yapılır (yaptırım listeleri TCKN taşımaz).

    ``screening_sync_subject_limit``ten kalabalık dosya kuyruğa alınır: yanıt **202** ve
    ``status: queued``; sonuç ``GET /screenings/{id}`` ile okunur.
    """
    entity = await entity_service.get_entity(session, entity_id)
    if entity is None:
        raise NotFoundError("Varlık bulunamadı.")
    if entity.status != EntityStatus.ACTIVE.value:
        raise ConflictError("Birleştirilmiş kayıt taranamaz; hedef kaydı tarayın.")

    thresholds = await _load_thresholds(session)
    subjects = await subjects_for_entity(session, entity)
    try:
        await billing_service.require_screening_quota(session, principal.tenant_id, len(subjects))
    except billing_service.QuotaExceededError as exc:
        raise QuotaExceededAppError(
            str(exc), details=[{"used": exc.used, "included": exc.included}]
        ) from exc
    if len(subjects) > settings.screening_sync_subject_limit:
        # Kalabalık dosya süre sınırına sığmaz: aynı öznelerle kuyruğa alınır (202).
        queued = await _queue_screening(
            session, principal, settings, subjects, thresholds, entity_id=entity.id
        )
        response.status_code = status.HTTP_202_ACCEPTED
        return ScreeningDetailResponse(**queued.model_dump(), candidates=[])
    try:
        screening = await screening_service.run_screening(
            session,
            yente,
            tenant_id=principal.tenant_id,
            subjects=subjects,
            thresholds=thresholds,
            dataset=settings.yente_dataset,
            algorithm=settings.yente_algorithm,
            requested_by_user_id=principal.user_id,
            requested_by_role=principal.role.value,
            entity_id=entity.id,
            retention_years=settings.document_retention_years,
            limit=settings.screening_candidate_limit,
        )
    except ScreeningInputError as exc:
        raise ValidationFailedError(str(exc)) from exc

    _mask_persisted_identifiers(screening)
    await session.flush()
    summary = await screening_service.summarize_screening(session, screening.id)
    if screening.status == "failed":
        response.status_code = status.HTTP_502_BAD_GATEWAY
    candidates = await screening_service.list_candidates(session, screening.id)
    return ScreeningDetailResponse(
        **_screening_response(screening, summary).model_dump(),
        candidates=[_candidate_response(candidate) for candidate in candidates],
    )


@router.post("/deep", response_model=ScreeningResponse, status_code=status.HTTP_202_ACCEPTED)
async def queue_deep_screening(
    body: ScreeningCreateRequest,
    principal: RequireScreeningRun,
    session: TenantSessionDep,
    settings: SettingsDep,
) -> ScreeningResponse:
    """Çok özneli (derin) taramayı kuyruğa alır; sonuç ``GET /screenings/{id}`` ile alınır.

    Kimlik numaraları göreve **mesajla** geçirilir, veritabanına maskeli yazılır: derin
    koşu da senkron koşuyla aynı KVKK kuralına uyar.
    """
    await _require_matching_entity(session, body)
    thresholds = await _load_thresholds(session)
    subjects = [_to_subject(body.subject, force_self=True)]
    subjects += [_to_subject(item, force_self=False) for item in body.related_subjects]
    try:
        await billing_service.require_screening_quota(session, principal.tenant_id, len(subjects))
    except billing_service.QuotaExceededError as exc:
        raise QuotaExceededAppError(
            str(exc), details=[{"used": exc.used, "included": exc.included}]
        ) from exc

    return await _queue_screening(
        session, principal, settings, subjects, thresholds, entity_id=body.entity_id
    )


async def _queue_screening(
    session: AsyncSession,
    principal: Principal,
    settings: Settings,
    subjects: list[ScreeningSubject],
    thresholds: ScreeningThresholds,
    *,
    entity_id: uuid.UUID | None,
) -> ScreeningResponse:
    try:
        screening, _queries, _snapshots = await screening_service.create_screening(
            session,
            tenant_id=principal.tenant_id,
            subjects=subjects,
            thresholds=thresholds,
            dataset=settings.yente_dataset,
            algorithm=settings.yente_algorithm,
            requested_by_user_id=principal.user_id,
            entity_id=entity_id,
            retention_years=settings.document_retention_years,
            status=ScreeningStatus.QUEUED,
            max_subjects=(
                screening_service.MAX_ENTITY_SUBJECTS
                if entity_id
                else screening_service.MAX_SUBJECTS_PER_RUN
            ),
        )
    except ScreeningInputError as exc:
        raise ValidationFailedError(str(exc)) from exc

    identifiers_by_key = {
        str(snapshot["key"]): dict(snapshot.get("identifiers") or {})
        for snapshot in screening.subjects
    }
    _mask_persisted_identifiers(screening)
    await session.flush()

    screening_id = screening.id
    actor_role = principal.role.value

    async def mark_failed(fresh: AsyncSession) -> None:
        row = await screening_service.get_screening(fresh, screening_id)
        if row is not None and row.status == ScreeningStatus.QUEUED.value:
            await screening_service.fail_screening(
                fresh, row, error="Tarama kuyruğa alınamadı; koşu yapılmadı.", actor_role=actor_role
            )

    enqueue_after_commit(
        session,
        TASK_SCREENING_RUN,
        kwargs={
            "tenant_id": str(principal.tenant_id),
            "screening_id": str(screening_id),
            "identifiers": identifiers_by_key,
            "actor_role": actor_role,
        },
        redis_url=settings.redis_url,
        on_failure=mark_failed,
        failure_message="Tarama kuyruğa alınamadı; koşu yapılmadı. Birazdan yeniden deneyin.",
    )
    summary = await screening_service.summarize_screening(session, screening.id)
    return _screening_response(screening, summary)
