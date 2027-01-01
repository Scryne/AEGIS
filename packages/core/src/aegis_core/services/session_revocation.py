"""Oturumları geçersiz kılma: hepsi (ekipten çıkarma, parola sıfırlama) ya da biri (çıkış).

Erişim jetonları imzayla doğrulanır ve süreleri dolana kadar geçerlidir; üyelik silinse de
elindeki jeton çalışmaya devam ederdi. Çıkarma anında Redis'e "bu kullanıcının bu andan önce
verilmiş jetonları geçersiz" damgası yazılır; ``get_principal`` ve ``/auth/refresh`` jetonun
``iat``'ını bu damgayla karşılaştırır. Damga yenileme jetonunun ömrü kadar yaşar: o süreden
sonra eski jetonların hepsi zaten dolmuştur. Yeniden davet edilen kişi yeni jeton alır
(``iat`` damgadan sonra) ve etkilenmez.

Çıkış yalnız o oturumu kapatır: aynı girişten doğan jetonlar ``sid`` iddiasını paylaşır ve kapatılan
``sid`` ayrı bir anahtarda tutulur. Kişinin başka cihazdaki oturumu sürer.
"""

from __future__ import annotations

import time
import uuid

from redis.asyncio import Redis

_KEY = "aegis:oturum-iptal:{user_id}"
_SESSION_KEY = "aegis:oturum-kapali:{session_id}"


async def revoke_user_sessions(redis: Redis, user_id: uuid.UUID, *, ttl_seconds: int) -> float:
    """Kullanıcının şimdiye kadar verilmiş tüm jetonlarını geçersiz kılar; damgayı döndürür."""
    stamp = time.time()
    await redis.set(_KEY.format(user_id=user_id), repr(stamp), ex=max(1, ttl_seconds))
    return stamp


async def revoke_session(redis: Redis, session_id: str, *, ttl_seconds: int) -> None:
    """Tek bir oturumu (aynı girişten doğan erişim ve yenileme jetonlarını) kapatır."""
    await redis.set(_SESSION_KEY.format(session_id=session_id), "1", ex=max(1, ttl_seconds))


async def is_token_revoked(
    redis: Redis, user_id: uuid.UUID, issued_at: float | None, session_id: str | None = None
) -> bool:
    """Jeton iptal damgasından önce verildiyse ya da oturumu çıkışla kapatıldıysa True."""
    keys = [_KEY.format(user_id=user_id)]
    if session_id is not None:
        keys.append(_SESSION_KEY.format(session_id=session_id))
    values = await redis.mget(keys)
    if len(values) > 1 and values[1] is not None:
        return True
    raw = values[0]
    if raw is None:
        return False
    # iat taşımayan (eski biçim) jeton damga varken güvenilmez.
    return issued_at is None or issued_at <= float(raw)
