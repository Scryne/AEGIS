"""Sağlık uçları: /healthz (liveness) ve /readyz (readiness)."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Request, Response, status
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from aegis_api.schemas import HealthResponse, ReadinessComponent, ReadinessResponse
from aegis_core.config import get_settings
from aegis_core.logging import get_logger
from aegis_core.screening.yente import YenteClient

logger = get_logger("aegis.api.health")
router = APIRouter(tags=["health"])

PROBE_TIMEOUT_SECONDS = 5.0


@router.get("/healthz", response_model=HealthResponse)
async def healthz() -> HealthResponse:
    """Liveness — süreç ayakta mı (bağımlılık kontrol etmez)."""
    return HealthResponse(status="ok")


def _unreachable(name: str, exc: Exception, *, required: bool = True) -> ReadinessComponent:
    """Uç herkese açıktır: ham hata (sunucu adı, port, kullanıcı) yalnız log'a yazılır."""
    logger.warning("hazirlik_yoklamasi_basarisiz", component=name, error=str(exc))
    return ReadinessComponent(
        name=name, healthy=False, detail="Bileşene ulaşılamıyor.", required=required
    )


async def _check_database(engine: AsyncEngine) -> ReadinessComponent:
    """Uygulamanın havuzlu engine'i üzerinden DB erişimini yoklar."""
    try:
        async with asyncio.timeout(PROBE_TIMEOUT_SECONDS), engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return ReadinessComponent(name="database", healthy=True)
    except Exception as exc:
        return _unreachable("database", exc)


async def _check_redis() -> ReadinessComponent:
    client: Redis = Redis.from_url(get_settings().redis_url)
    try:
        async with asyncio.timeout(PROBE_TIMEOUT_SECONDS):
            await client.ping()
        return ReadinessComponent(name="redis", healthy=True)
    except Exception as exc:
        return _unreachable("redis", exc)
    finally:
        await client.aclose()


async def _check_yente(client: YenteClient) -> ReadinessComponent:
    """Tarama motorunu yoklar — bilgi amaçlı (hazırlığı bloke ETMEZ, bkz. şema)."""
    try:
        healthy = await client.is_ready()
    except Exception as exc:
        return _unreachable("yente", exc, required=False)
    return ReadinessComponent(
        name="yente",
        healthy=healthy,
        detail=None if healthy else "yente hazır değil (tarama uçları 502 döner).",
        required=False,
    )


@router.get("/readyz", response_model=ReadinessResponse)
async def readyz(request: Request, response: Response) -> ReadinessResponse:
    """Readiness — zorunlu bağımlılıklar (DB, Redis) erişilebilir mi; değilse 503.

    yente durumu da raporlanır ama hazırlığı bloke etmez: motor düştüğünde kimlik ve
    görüntüleme işlevleri ayakta kalmalıdır.
    """
    engine: AsyncEngine = request.app.state.engine
    components = [
        await _check_database(engine),
        await _check_redis(),
        await _check_yente(request.app.state.yente_client),
    ]
    ready = all(component.healthy for component in components if component.required)
    if not ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return ReadinessResponse(ready=ready, components=components)
