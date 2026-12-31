"""Saklama süresi hesabı (KVKK, Invariant 4) — takvim yılıyla, tek yerden.

``365 * yıl`` gün, araya giren her artık yıl için bir gün kısa kalır: beş yıllık yükümlülük
1–2 gün erken biterdi. 29 Şubat'ta başlayan süre 1 Mart'ta dolar; kısaltılmaz.
"""

from __future__ import annotations

from datetime import UTC, datetime


def retention_deadline(years: int, *, start: datetime | None = None) -> datetime:
    """``start`` (varsayılan: şimdi) üzerine ``years`` takvim yılı ekler."""
    base = start or datetime.now(UTC)
    try:
        return base.replace(year=base.year + years)
    except ValueError:
        return base.replace(year=base.year + years, month=3, day=1)
