"""Önceki insan kararlarının yeniden taramada tanınması.

Aynı varlık her gece yeniden taranır; aynı liste kaydı yeni bir aday satırı olarak döner. Kararın
taşınabilmesi için "aynı aday" sorusunun **konuma bağlı olmayan** bir cevabı gerekir: koşu içi
anahtar (``s0``, ``s1``) bir yönetici eklenip çıkınca başka kişiye kayar ve A için verilen eleme
kararı B'ye yapışırdı.

Kimlik üç parçadır: öznenin kütükteki kaydı (biliniyorsa), adı ve dış liste kaydı.

* Ad **olduğu gibi** (yalnız harf/noktalama kanonik) karşılaştırılır; tüzel ekler atılmaz:
  "ABC Ltd" için verilen karar "ABC A.Ş."ye taşınmaz.
* Aynı adlı iki farklı kişi kütük kaydıyla ayrılır. Kayıt bilgisi taşımayan eski koşularda
  yalnız ad kullanılır.

Karar taşıma onay **üretmez** (ADR-0006): yalnız bir insanın aynı özne ve aynı liste kaydı için
verdiği kararı tekrarlar, ``carried_from_id`` ile kaynağını gösterir (ADR-0020). Elenen kayda
sonradan yeni bir konu etiketi eklenmişse eleme taşınmaz, yeniden karar istenir.
"""

from __future__ import annotations

import uuid
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from aegis_core.models import MatchCandidate, Screening, ScreeningStatus
from aegis_core.screening.normalization import canonicalize, to_ascii
from aegis_core.screening.thresholds import MatchDecision

OUTCOME_OK = "ok"
OUTCOME_FAILED = "failed"
OUTCOME_TRUNCATED = "truncated"
"""Aday sayısı sınırı aştı: karar bandında gösterilemeyen aday var."""

_EPOCH = datetime.min.replace(tzinfo=UTC)


@dataclass(frozen=True)
class SubjectIdentity:
    name: str
    entity_ref: str = ""

    def compatible(self, other: SubjectIdentity) -> bool:
        if self.name != other.name:
            return False
        return not self.entity_ref or not other.entity_ref or self.entity_ref == (other.entity_ref)

    @property
    def key(self) -> str:
        return f"{self.name}|{self.entity_ref}"


def identity_of(name: str, entity_ref: uuid.UUID | str | None = None) -> SubjectIdentity:
    return SubjectIdentity(to_ascii(canonicalize(name)), str(entity_ref) if entity_ref else "")


def snapshot_identity(snapshot: Mapping[str, Any]) -> SubjectIdentity:
    return identity_of(str(snapshot.get("name") or ""), snapshot.get("entity_id"))


def identities_by_key(snapshots: Iterable[Mapping[str, Any]]) -> dict[str, SubjectIdentity]:
    return {str(s.get("key")): snapshot_identity(s) for s in snapshots}


def candidate_identity(
    candidate: MatchCandidate, by_key: Mapping[str, SubjectIdentity]
) -> SubjectIdentity:
    return by_key.get(candidate.subject_key) or identity_of(candidate.subject_name)


def screened_identities(screening: Screening) -> list[SubjectIdentity]:
    """Bu koşuda gerçekten **sonuç alınan** özneler (kısmi koşuda bir alt küme)."""
    return [
        snapshot_identity(s)
        for s in screening.subjects
        if (
            s["outcome"] != OUTCOME_FAILED
            if s.get("outcome")
            else screening.status == ScreeningStatus.COMPLETED.value
        )
    ]


@dataclass(frozen=True)
class HumanDecision:
    identity: SubjectIdentity
    candidate: MatchCandidate

    @property
    def confirmed(self) -> bool:
        return self.candidate.decision == MatchDecision.CONFIRMED.value

    def applies_to(self, topics: Iterable[object]) -> bool:
        """Onay hep geçerlidir; eleme yalnız kayıt yeni bir konu kazanmadıysa."""
        if self.confirmed:
            return True
        return {str(t) for t in topics} <= {str(t) for t in self.candidate.topics or ()}


@dataclass
class DecisionBook:
    """Bir varlığın geçmişindeki insan kararları; aynı aday için en sonuncusu geçerlidir."""

    entries: dict[str, list[HumanDecision]] = field(default_factory=dict)

    @classmethod
    def build(
        cls, rows: Sequence[tuple[MatchCandidate, Sequence[Mapping[str, Any]]]]
    ) -> DecisionBook:
        book = cls()
        for candidate, snapshots in rows:
            identity = candidate_identity(candidate, identities_by_key(snapshots))
            book.entries.setdefault(candidate.external_id, []).append(
                HumanDecision(identity, candidate)
            )
        for items in book.entries.values():
            items.sort(key=lambda d: d.candidate.reviewed_at or _EPOCH, reverse=True)
        return book

    def find(self, identity: SubjectIdentity, external_id: str) -> HumanDecision | None:
        matches = [d for d in self.entries.get(external_id, ()) if d.identity.compatible(identity)]
        if not identity.entity_ref and len({d.identity.entity_ref for d in matches} - {""}) > 1:
            return None  # aynı adlı iki kayıt var; hangisi olduğu bilinmiyor
        return matches[0] if matches else None

    def confirmed(self) -> list[HumanDecision]:
        """Hâlâ geçerli onaylar: aynı aday için daha yeni bir eleme varsa düşer."""
        out: list[HumanDecision] = []
        for external_id, items in self.entries.items():
            for item in items:
                if not item.confirmed or self.find(item.identity, external_id) is not item:
                    continue
                if any(
                    o.candidate.external_id == external_id and o.identity.compatible(item.identity)
                    for o in out
                ):
                    continue
                out.append(item)
        return out


async def load_decisions(session: AsyncSession, entity_id: uuid.UUID) -> DecisionBook:
    """Varlığın bütün geçmişindeki insan kararları (taşınmış kopyalar hariç)."""
    rows = await session.execute(
        select(MatchCandidate, Screening.subjects)
        .join(Screening, Screening.id == MatchCandidate.screening_id)
        .where(
            Screening.entity_id == entity_id,
            MatchCandidate.decided_automatically.is_(False),
            MatchCandidate.carried_from_id.is_(None),
            MatchCandidate.decision != MatchDecision.PENDING.value,
        )
    )
    return DecisionBook.build([(c, s or []) for c, s in rows])
