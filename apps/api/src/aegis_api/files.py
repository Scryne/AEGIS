"""Nesne deposundaki dosyayı API üzerinden indirme.

İmzalı bağlantı deponun adresini taşır; üretimde depo yalnız iç ağdadır (``minio:9000``) ve
tarayıcı o adrese ulaşamaz. Dosya bu yüzden oturumla korunan uçtan akıtılır; içerik, kayıttaki
özetle karşılaştırılmadan verilmez.
"""

from __future__ import annotations

from urllib.parse import quote

from starlette.concurrency import run_in_threadpool
from starlette.responses import Response

from aegis_api.errors import ConflictError, ServiceUnavailableError
from aegis_core.config import Settings
from aegis_core.documents.storage import StorageError, get_object, safe_filename, sha256_hex
from aegis_core.logging import get_logger

logger = get_logger("aegis.api.files")


async def stored_file_response(
    key: str, *, sha256: str, filename: str, content_type: str, settings: Settings
) -> Response:
    """Depodaki nesneyi ek (attachment) olarak döndürür; özeti tutmayan dosya verilmez."""
    try:
        data = await run_in_threadpool(get_object, key, settings)
    except StorageError as exc:
        logger.error("dosya_okunamadi", key=key, error=str(exc))
        raise ServiceUnavailableError("Belge deposuna ulaşılamıyor; yeniden deneyin.") from exc
    if sha256_hex(data) != sha256:
        logger.error("dosya_ozeti_tutmuyor", key=key)
        raise ConflictError("Depodaki dosya kayıttaki özetle uyuşmuyor; dosya verilmedi.")
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{safe_filename(filename)}"; '
                f"filename*=UTF-8''{quote(filename)}"
            ),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
