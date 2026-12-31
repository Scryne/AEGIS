"""Durum tespiti dosyasının toplanması — ``DossierData`` (E1.5).

ROADMAP E1.5'in içerik listesi birebir karşılanır: *"profile, screening results incl.
dismissed-with-reason matches, discrepancies, source references, run timestamps +
dataset versions"*.

**Elenen eşleşmeler rapordan çıkarılmaz.** Otomatik elenen bir aday da, gerekçesiyle
birlikte dosyada görünür (ADR-0006: "hiçbir aday silinmez"). MASAK denetiminde savunma
"neye baktık ve neden elemedik"tir; yalnız onaylananları basan bir rapor bu soruyu
cevaplayamaz.

**Kişisel veri raporda maskelidir.** Dosya kurumdan dışarı çıkan bir belgedir; TCKN
``mask_identifier`` ile son dört hanesi görünecek şekilde yazılır (ADR-0005'in duruşu:
şifreli kolon + gösterimde maske). Vergi/MERSİS/LEI kamuya açık kütük numaralarıdır ve
tam yazılır.

Toplama işi oluşturuculardan (PDF/Word) **ayrıdır**: iki biçim de aynı ``DossierData``
nesnesinden beslenir, böylece PDF ile Word'ün içeriği birbirinden ayrışamaz.
"""

from __future__ import annotations

import uuid
from collections.abc import Collection, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from aegis_core.config import get_settings
from aegis_core.entities import service as entity_service
from aegis_core.models import (
    Discrepancy,
    Document,
    Entity,
    EntityAttribute,
    MatchCandidate,
    Relationship,
    Screening,
    ScreeningStatus,
)
from aegis_core.reports import labels
from aegis_core.reports.risk import (
    CoverageView,
    DiscrepancyView,
    MatchView,
    RiskAssessment,
    ScreeningView,
    assess_risk,
)
from aegis_core.reports.score import RiskScore
from aegis_core.screening.decisions import (
    OUTCOME_FAILED,
    OUTCOME_TRUNCATED,
    DecisionBook,
    SubjectIdentity,
    candidate_identity,
    identities_by_key,
    identity_of,
    load_decisions,
    screened_identities,
    snapshot_identity,
)
from aegis_core.screening.thresholds import MatchDecision

# Dosyaya girecek en fazla tarama koşusu (en yeniden eskiye). Bir varlık için onlarca
# koşu birikebilir; rapor okunabilir kalmalı ve PDF şişmemelidir.
MAX_SCREENINGS_IN_DOSSIER = 10


@dataclass(frozen=True)
class ProfileField:
    """Kimlik bölümünde basılan tek bir alan."""

    label: str
    value: str


@dataclass(frozen=True)
class RelatedParty:
    """Dosyadaki ilgili taraf (yönetici, ortak, gerçek faydalanıcı …)."""

    name: str
    rel_type_label: str
    role_title: str | None
    ownership_percent: str
    source_label: str
    source_ref: str | None


@dataclass(frozen=True)
class ObservationRow:
    """Provenans tablosunun bir satırı: değer + kaynağı + gözlem zamanı."""

    attribute_label: str
    value: str
    source_label: str
    source_ref: str | None
    observed_at: str


@dataclass(frozen=True)
class DocumentRow:
    """Dosyaya kanıt olarak eklenmiş bir belge."""

    filename: str
    doc_type_label: str
    uploaded_at: str
    sha256: str
    source_ref: str | None


@dataclass(frozen=True)
class MatchRow:
    """Rapordaki bir aday eşleşme (elenenler dahil)."""

    subject_name: str
    subject_role_label: str
    caption: str
    score: str
    decision: str
    """Ham karar değeri (``MatchDecision``) — bölümleme etiket metnine bağlanmasın."""

    decision_label: str
    band_label: str
    decided_automatically: bool
    flagged: bool
    topics: str
    datasets: str
    source_url: str | None
    review_note: str | None
    match_features: str
    """"Neden eşleşti": skoru oluşturan özellikler (şeffaflık gereği raporda da vardır)."""

    carried: bool = False
    """Karar bu koşuda verilmedi; aynı aday için daha önce verilmiş insan kararı taşındı."""


@dataclass(frozen=True)
class ScreeningSection:
    """Bir tarama koşusunun rapordaki bölümü."""

    screening_id: uuid.UUID
    status_label: str
    succeeded: bool
    dataset: str
    algorithm: str
    thresholds: str
    started_at: str
    completed_at: str
    duration: str
    error: str | None
    dataset_versions: dict[str, Any]
    matches: tuple[MatchRow, ...]
    unscreened: tuple[str, ...] = ()
    """Bu koşuda sonuç alınamayan özneler."""

    truncated: tuple[str, ...] = ()
    subject_count: int = 0

    @property
    def partial(self) -> bool:
        """Tamamlanamadı ama bir kısmı sonuç verdi."""
        return not self.succeeded and (
            bool(self.matches) or 0 < len(self.unscreened) < self.subject_count
        )

    @property
    def confirmed(self) -> tuple[MatchRow, ...]:
        """Onaylanmış eşleşmeler."""
        return self._by_decision(MatchDecision.CONFIRMED)

    @property
    def dismissed(self) -> tuple[MatchRow, ...]:
        """Gerekçesiyle elenmiş eşleşmeler — rapordan ÇIKARILMAZ."""
        return self._by_decision(MatchDecision.DISMISSED)

    @property
    def pending(self) -> tuple[MatchRow, ...]:
        """Karar bekleyen eşleşmeler."""
        return self._by_decision(MatchDecision.PENDING)

    def _by_decision(self, decision: MatchDecision) -> tuple[MatchRow, ...]:
        return tuple(row for row in self.matches if row.decision == decision.value)


@dataclass(frozen=True)
class DiscrepancyRow:
    """Rapordaki bir tutarsızlık (kapatılmış olanlar da görünür)."""

    attribute_label: str
    severity_label: str
    status_label: str
    declared_value: str
    observed_value: str
    observed_source_label: str
    observed_source_ref: str | None
    resolution_note: str | None
    reviewed_at: str


@dataclass(frozen=True)
class DossierData:
    """Bir dosyanın rapora girecek tüm içeriği (biçimden bağımsız)."""

    entity_id: uuid.UUID
    title: str
    subject_name: str
    subject_kind_label: str
    generated_at: datetime
    generated_by: str | None
    organization_name: str | None
    risk: RiskAssessment
    profile: tuple[ProfileField, ...] = ()
    related_parties: tuple[RelatedParty, ...] = ()
    screenings: tuple[ScreeningSection, ...] = ()
    discrepancies: tuple[DiscrepancyRow, ...] = ()
    documents: tuple[DocumentRow, ...] = ()
    observations: tuple[ObservationRow, ...] = ()
    dataset_versions: dict[str, Any] = field(default_factory=dict)
    screening_ids: tuple[uuid.UUID, ...] = ()

    @property
    def generated_at_label(self) -> str:
        """Üretim zamanı (rapor kapağında)."""
        return labels.format_datetime(self.generated_at)

    # Dosyada risk puanı dökümü (E2.3). Önizleme gibi puansız kullanımlarda bölüm basılmaz.
    score: RiskScore | None = None


# ── Yardımcılar ──────────────────────────────────────────────────────────────


def _profile_fields(entity: Entity) -> tuple[ProfileField, ...]:
    """Kimlik alanlarını rapor sırasıyla toplar (boş olanlar basılmaz)."""
    national_id = entity_service.mask_identifier(entity.national_id) if entity.national_id else None
    pairs: list[tuple[str, object]] = [
        ("Unvan / ad", entity.name),
        ("Tür", labels.label(labels.SCHEMA_LABELS, entity.schema_type)),
        ("Vergi no", entity.tax_number),
        ("MERSİS no", entity.mersis_number),
        ("Ticaret sicil no", entity.trade_registry_number),
        ("LEI", entity.lei_code),
        ("T.C. kimlik no (maskeli)", national_id),
        ("Ülke", entity.country),
        ("Adres", entity.address),
        ("Kuruluş tarihi", entity.incorporation_date),
        ("Doğum tarihi", entity.birth_date),
        ("Kayıt oluşturma", entity.created_at),
    ]
    return tuple(
        ProfileField(label=name, value=labels.format_value(value))
        for name, value in pairs
        if value not in (None, "")
    )


def _match_features(features: dict[str, Any]) -> str:
    """Skoru oluşturan özellikleri okunur tek satıra çevirir (en etkili üçü)."""
    if not features:
        return "—"
    ranked = sorted(
        ((str(name), value) for name, value in features.items()),
        key=lambda item: abs(float(item[1])) if isinstance(item[1], int | float) else 0.0,
        reverse=True,
    )[:3]
    return ", ".join(
        f"{name}: {value:.2f}" if isinstance(value, int | float) else f"{name}: {value}"
        for name, value in ranked
    )


def _match_row(candidate: MatchCandidate) -> MatchRow:
    topics = candidate.topics if isinstance(candidate.topics, list) else []
    datasets = candidate.datasets if isinstance(candidate.datasets, list) else []
    return MatchRow(
        subject_name=candidate.subject_name,
        subject_role_label=labels.label(labels.SUBJECT_ROLE_LABELS, candidate.subject_role),
        caption=candidate.caption,
        score=f"{candidate.score:.2f}",
        decision=candidate.decision,
        decision_label=labels.label(labels.DECISION_LABELS, candidate.decision),
        band_label=labels.label(labels.BAND_LABELS, candidate.band),
        decided_automatically=candidate.decided_automatically,
        carried=candidate.carried_from_id is not None,
        flagged=candidate.flagged,
        topics=", ".join(str(topic) for topic in topics) or "—",
        datasets=", ".join(str(item) for item in datasets) or "—",
        source_url=candidate.source_url,
        review_note=candidate.review_note,
        match_features=_match_features(candidate.features or {}),
    )


def _match_view(candidate: MatchCandidate, *, extra_topics: Sequence[str] = ()) -> MatchView:
    topics = candidate.topics if isinstance(candidate.topics, list) else []
    topics = list(dict.fromkeys([*topics, *extra_topics]))
    datasets = candidate.datasets if isinstance(candidate.datasets, list) else []
    return MatchView(
        subject_name=candidate.subject_name,
        caption=candidate.caption,
        score=candidate.score,
        decision=candidate.decision,
        band=candidate.band,
        flagged=candidate.flagged,
        decided_automatically=candidate.decided_automatically,
        topics=tuple(str(topic) for topic in topics),
        datasets=tuple(str(item) for item in datasets),
        source_url=candidate.source_url,
        review_note=candidate.review_note,
    )


def _names_with_outcome(screening: Screening, outcome: str) -> tuple[str, ...]:
    return tuple(str(s["name"]) for s in screening.subjects if s.get("outcome") == outcome)


def _duration_label(duration_ms: int | None) -> str:
    if duration_ms is None:
        return "—"
    return f"{duration_ms / 1000:.1f} sn"


def _thresholds_label(thresholds: dict[str, Any]) -> str:
    """Koşu anındaki eşik bandını okunur biçimde yazar (raporda donmuş provenans)."""
    if not thresholds:
        return "—"
    parts = []
    if "auto_dismiss_below" in thresholds:
        parts.append(f"otomatik eleme < {thresholds['auto_dismiss_below']}")
    if "auto_flag_at" in thresholds:
        parts.append(f"otomatik işaretleme ≥ {thresholds['auto_flag_at']}")
    if "candidate_cutoff" in thresholds:
        parts.append(f"aday alt kesme {thresholds['candidate_cutoff']}")
    return "; ".join(parts) or "—"


def _discrepancy_row(item: Discrepancy) -> DiscrepancyRow:
    return DiscrepancyRow(
        attribute_label=labels.label(labels.ATTRIBUTE_LABELS, item.attribute_name),
        severity_label=labels.label(labels.SEVERITY_LABELS, item.severity),
        status_label=labels.label(labels.DISCREPANCY_STATUS_LABELS, item.status),
        declared_value=item.declared_value,
        observed_value=item.observed_value,
        observed_source_label=labels.label(labels.SOURCE_LABELS, item.observed_source_type),
        observed_source_ref=item.observed_source_ref,
        resolution_note=item.resolution_note,
        reviewed_at=labels.format_datetime(item.reviewed_at),
    )


def _discrepancy_view(item: Discrepancy) -> DiscrepancyView:
    return DiscrepancyView(
        attribute_label=labels.label(labels.ATTRIBUTE_LABELS, item.attribute_name),
        severity=item.severity,
        status=item.status,
        declared_value=item.declared_value,
        observed_value=item.observed_value,
        observed_source_ref=item.observed_source_ref,
    )


def _observation_row(attribute: EntityAttribute) -> ObservationRow:
    return ObservationRow(
        attribute_label=labels.label(labels.ATTRIBUTE_LABELS, attribute.name),
        value=attribute.value,
        source_label=labels.label(labels.SOURCE_LABELS, attribute.source_type),
        source_ref=attribute.source_ref,
        observed_at=labels.format_datetime(attribute.observed_at),
    )


def _ownership_label(value: object) -> str:
    return "—" if value is None else f"%{value}"


# ── Sorgular ─────────────────────────────────────────────────────────────────


async def _load_screenings(
    session: AsyncSession, entity_id: uuid.UUID, must_include: Collection[uuid.UUID] = ()
) -> list[tuple[Screening, list[MatchCandidate]]]:
    """Varlığın tarama koşularını adaylarıyla yükler (en yeniden eskiye).

    Son ``MAX_SCREENINGS_IN_DOSSIER`` koşuya, geçerli bir **onayın** verildiği daha eski
    koşular da eklenir: gece izlemesi on günde on koşu üretir, onaylı bir yaptırım bulgusu
    sırf eskidiği için dosyadan düşemez.

    Adaylar ORM ilişkisiyle değil açık sorguyla çekilir (gerekçe:
    ``models.screening.Screening.candidate_count`` docstring'i).
    """
    screenings = list(
        await session.scalars(
            select(Screening)
            .where(Screening.entity_id == entity_id)
            .order_by(Screening.created_at.desc())
            .limit(MAX_SCREENINGS_IN_DOSSIER)
        )
    )
    missing = set(must_include) - {screening.id for screening in screenings}
    if missing:
        screenings += list(
            await session.scalars(
                select(Screening)
                .where(Screening.id.in_(missing))
                .order_by(Screening.created_at.desc())
            )
        )
    loaded: list[tuple[Screening, list[MatchCandidate]]] = []
    for screening in screenings:
        candidates = list(
            await session.scalars(
                select(MatchCandidate)
                .where(MatchCandidate.screening_id == screening.id)
                .order_by(MatchCandidate.score.desc())
            )
        )
        loaded.append((screening, candidates))
    return loaded


type _ScreeningPairs = Sequence[tuple[Screening, Sequence[MatchCandidate]]]


def effective_screenings(pairs: _ScreeningPairs, decisions: DecisionBook) -> list[ScreeningView]:
    """Koşuları risk kurallarının göreceği hâle indirir (en yeniden eskiye).

    Her aday **bir kez** ve son durumuyla sayılır:

    * Onay, hangi koşuda verilmiş olursa olsun daha yeni bir eleme onu kaldırana dek geçerlidir;
      konu etiketleri kaydın en yeni hâliyle birleştirilir (PEP olarak onaylanan kayda sonradan
      yaptırım eklenmişse bulgu yaptırımdır).
    * Bekleyen aday, aynı aday için başka koşuda karar verilmişse bekliyor sayılmaz; öznesi daha
      yeni bir koşuda tarandıysa ve kayıt artık gelmiyorsa hiç sayılmaz.
    """
    newest_topics: dict[tuple[str, str], list[str]] = {}
    for screening, candidates in pairs:
        by_key = identities_by_key(screening.subjects)
        for candidate in candidates:
            key = (candidate_identity(candidate, by_key).name, candidate.external_id)
            newest_topics.setdefault(key, [str(t) for t in candidate.topics or ()])

    confirmed: dict[uuid.UUID, list[MatchView]] = {}
    for item in decisions.confirmed():
        topics = newest_topics.get((item.identity.name, item.candidate.external_id), [])
        confirmed.setdefault(item.candidate.screening_id, []).append(
            _match_view(item.candidate, extra_topics=topics)
        )

    views: list[ScreeningView] = []
    covered: list[SubjectIdentity] = []
    for screening, candidates in pairs:
        by_key = identities_by_key(screening.subjects)
        matches = confirmed.pop(screening.id, [])
        for candidate in candidates:
            if candidate.decision != MatchDecision.PENDING.value:
                continue
            identity = candidate_identity(candidate, by_key)
            if any(identity.compatible(done) for done in covered):
                continue
            previous = decisions.find(identity, candidate.external_id)
            if previous is not None and previous.applies_to(candidate.topics or ()):
                continue
            matches.append(_match_view(candidate))
        screened = screened_identities(screening)
        unscreened = [i for i in by_key.values() if i not in screened]
        views.append(
            ScreeningView(
                status=screening.status,
                completed_at=screening.completed_at,
                dataset=screening.dataset,
                matches=tuple(matches),
                error=screening.error,
                superseded=bool(unscreened)
                and all(any(i.compatible(done) for done in covered) for i in unscreened),
            )
        )
        covered += screened
    return views


def coverage_view(
    pairs: _ScreeningPairs,
    subjects: Sequence[tuple[SubjectIdentity, str]],
    *,
    staleness_hours: int,
) -> CoverageView:
    """Dosyanın **bugünkü** öznelerinden hangileri için güvenilir sonuç var."""
    uncovered: list[str] = []
    truncated: list[str] = []
    for identity, name in subjects:
        for screening, _candidates in pairs:
            snapshot = next(
                (
                    s
                    for s in screening.subjects
                    if snapshot_identity(s).compatible(identity)
                    and snapshot_identity(s) in screened_identities(screening)
                ),
                None,
            )
            if snapshot is not None:
                if snapshot.get("outcome") == OUTCOME_TRUNCATED:
                    truncated.append(name)
                break
        else:
            uncovered.append(name)

    last = next((s for s, _ in pairs if s.status == ScreeningStatus.COMPLETED.value), None)
    stale: list[str] = []
    if last is not None and last.completed_at is not None:
        for name, entry in sorted((last.dataset_versions or {}).items()):
            if isinstance(entry, dict) and entry.get("entity_count") == 0:
                stale.append(f"{name} (liste yüklü değil)")
                continue
            exported = _parse_iso(entry.get("last_export_at")) if isinstance(entry, dict) else None
            if exported is None or last.completed_at - exported > timedelta(hours=staleness_hours):
                stale.append(name)
        if not last.dataset_versions:
            stale.append("sürüm bilgisi kaydedilmemiş")
    return CoverageView(
        uncovered=tuple(uncovered),
        truncated=tuple(truncated),
        stale_lists=tuple(stale),
        last_completed_at=last.completed_at if last else None,
    )


def _parse_iso(value: object) -> datetime | None:
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return None


async def _load_related_parties(session: AsyncSession, entity: Entity) -> tuple[RelatedParty, ...]:
    """Varlığa bağlı tarafları adlarıyla toplar."""
    relationships: Sequence[Relationship] = await entity_service.list_relationships(
        session, entity.id
    )
    parties: list[RelatedParty] = []
    for relationship in relationships:
        other_id = (
            relationship.source_entity_id
            if relationship.target_entity_id == entity.id
            else relationship.target_entity_id
        )
        other = await entity_service.get_entity(session, other_id)
        parties.append(
            RelatedParty(
                name=other.name if other else "(kayıt bulunamadı)",
                rel_type_label=labels.label(labels.REL_TYPE_LABELS, relationship.rel_type),
                role_title=relationship.role_title,
                ownership_percent=_ownership_label(relationship.ownership_percent),
                source_label=labels.label(labels.SOURCE_LABELS, relationship.source_type),
                source_ref=relationship.source_ref,
            )
        )
    return tuple(parties)


async def build_dossier(
    session: AsyncSession,
    entity: Entity,
    *,
    generated_by: str | None = None,
    organization_name: str | None = None,
    generated_at: datetime | None = None,
) -> DossierData:
    """Bir varlık için dosyanın tüm içeriğini toplar ve risk özetini hesaplar.

    Oturum kiracı bağlamlı olmalıdır (``get_tenant_session``): tüm sorgular RLS ile
    çağıranın kiracısıyla sınırlıdır.
    """
    now = generated_at or datetime.now(UTC)

    decisions = await load_decisions(session, entity.id)
    screening_pairs = await _load_screenings(
        session, entity.id, {item.candidate.screening_id for item in decisions.confirmed()}
    )
    current_subjects = [
        (identity_of(item.name, item.id), item.name)
        for item, _role in await entity_service.screening_subjects_for(session, entity)
    ]
    discrepancies = await entity_service.list_discrepancies(session, entity_id=entity.id)
    attributes = await entity_service.list_attributes(session, entity.id)
    documents = list(
        await session.scalars(
            select(Document)
            .where(Document.entity_id == entity.id)
            .order_by(Document.created_at.desc())
        )
    )
    related_parties = await _load_related_parties(session, entity)

    sections: list[ScreeningSection] = []
    dataset_versions: dict[str, Any] = {}
    for screening, candidates in screening_pairs:
        versions = screening.dataset_versions or {}
        # En yeni koşu önce geldiği için setdefault "en güncel sürümü koru" demektir.
        for name, value in versions.items():
            dataset_versions.setdefault(name, value)
        sections.append(
            ScreeningSection(
                screening_id=screening.id,
                status_label=labels.label(labels.SCREENING_STATUS_LABELS, screening.status),
                succeeded=screening.status == "completed",
                dataset=screening.dataset,
                algorithm=screening.algorithm,
                thresholds=_thresholds_label(screening.thresholds or {}),
                started_at=labels.format_datetime(screening.started_at),
                completed_at=labels.format_datetime(screening.completed_at),
                duration=_duration_label(screening.duration_ms),
                error=screening.error,
                unscreened=_names_with_outcome(screening, OUTCOME_FAILED),
                truncated=_names_with_outcome(screening, OUTCOME_TRUNCATED),
                subject_count=len(screening.subjects),
                dataset_versions=versions,
                matches=tuple(_match_row(candidate) for candidate in candidates),
            )
        )

    risk = assess_risk(
        screenings=effective_screenings(screening_pairs, decisions),
        discrepancies=[_discrepancy_view(item) for item in discrepancies],
        assessed_at=now,
        coverage=coverage_view(
            screening_pairs,
            current_subjects,
            staleness_hours=get_settings().sanctions_staleness_hours,
        ),
    )

    return DossierData(
        entity_id=entity.id,
        title=f"Müşteri Tanıma Dosyası — {entity.name}",
        subject_name=entity.name,
        subject_kind_label=labels.label(labels.SCHEMA_LABELS, entity.schema_type),
        generated_at=now,
        generated_by=generated_by,
        organization_name=organization_name,
        risk=risk,
        profile=_profile_fields(entity),
        related_parties=related_parties,
        screenings=tuple(sections),
        discrepancies=tuple(_discrepancy_row(item) for item in discrepancies),
        documents=tuple(
            DocumentRow(
                filename=document.filename,
                doc_type_label=labels.label(labels.DOC_TYPE_LABELS, document.doc_type),
                uploaded_at=labels.format_datetime(document.created_at),
                sha256=document.sha256,
                source_ref=document.source_ref,
            )
            for document in documents
        ),
        observations=tuple(_observation_row(attribute) for attribute in attributes),
        dataset_versions=dataset_versions,
        screening_ids=tuple(screening.id for screening, _ in screening_pairs),
    )


def dataset_version_rows(versions: dict[str, Any]) -> tuple[tuple[str, str, str], ...]:
    """Veri kümesi sürümlerini (ad, sürüm, son güncelleme) satırlarına çevirir."""
    rows: list[tuple[str, str, str]] = []
    for name in sorted(versions):
        entry = versions[name]
        if isinstance(entry, dict):
            version = str(entry.get("version") or "—")
            exported = entry.get("last_export_at")
            rows.append((name, version, _iso_to_label(exported)))
        else:
            rows.append((name, str(entry), "—"))
    return tuple(rows)


def _iso_to_label(value: object) -> str:
    """ISO zaman damgasını rapor biçimine çevirir; çözümlenemezse ham hâlini korur."""
    if not value:
        return "—"
    try:
        parsed = datetime.fromisoformat(str(value))
    except ValueError:
        return str(value)
    return labels.format_datetime(parsed)


__all__ = [
    "MAX_SCREENINGS_IN_DOSSIER",
    "DiscrepancyRow",
    "DocumentRow",
    "DossierData",
    "MatchRow",
    "ObservationRow",
    "ProfileField",
    "RelatedParty",
    "ScreeningSection",
    "build_dossier",
    "dataset_version_rows",
]
