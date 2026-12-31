"""Tutarlı hata modeli: makine-okur kod + kullanıcı-okur mesaj.

Tüm hatalar tek bir JSON gövdesiyle döner::

    {"error": {"code": "not_found", "message": "...", "details": [...]}}
"""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from redis.exceptions import RedisError
from sqlalchemy.exc import DataError, IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from aegis_core.logging import get_logger
from aegis_core.security.encryption import DecryptionError

logger = get_logger("aegis.api.errors")


class ErrorCode(StrEnum):
    """Makine-okur hata kodları."""

    VALIDATION_ERROR = "validation_error"
    NOT_FOUND = "not_found"
    DATA_UNREADABLE = "data_unreadable"
    UNAUTHORIZED = "unauthorized"
    FORBIDDEN = "forbidden"
    CONFLICT = "conflict"
    RATE_LIMITED = "rate_limited"
    QUOTA_EXCEEDED = "quota_exceeded"
    PLAN_LIMIT = "plan_limit"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    PAYLOAD_TOO_LARGE = "payload_too_large"
    SERVICE_UNAVAILABLE = "service_unavailable"
    INTERNAL_ERROR = "internal_error"


class ErrorDetail(BaseModel):
    """Hata gövdesinin çekirdeği."""

    code: ErrorCode
    message: str
    details: list[dict[str, Any]] | None = None


class ErrorResponse(BaseModel):
    """Tüm hata yanıtlarının zarf şeması."""

    error: ErrorDetail


class AppError(Exception):
    """Uygulama hatalarının temeli. Alt sınıflar kod/HTTP durumunu belirler."""

    status_code: int = status.HTTP_400_BAD_REQUEST
    code: ErrorCode = ErrorCode.INTERNAL_ERROR

    def __init__(
        self,
        message: str,
        *,
        code: ErrorCode | None = None,
        status_code: int | None = None,
        details: list[dict[str, Any]] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details
        self.headers = headers


class NotFoundError(AppError):
    """Kaynak bulunamadı (404)."""

    status_code = status.HTTP_404_NOT_FOUND
    code = ErrorCode.NOT_FOUND


class UnauthorizedError(AppError):
    """Kimlik doğrulanmadı (401)."""

    status_code = status.HTTP_401_UNAUTHORIZED
    code = ErrorCode.UNAUTHORIZED


class ForbiddenError(AppError):
    """Yetki yok (403)."""

    status_code = status.HTTP_403_FORBIDDEN
    code = ErrorCode.FORBIDDEN


class ConflictError(AppError):
    """Çakışma (409)."""

    status_code = status.HTTP_409_CONFLICT
    code = ErrorCode.CONFLICT


class ValidationFailedError(AppError):
    """İçerik doğrulaması başarısız (400) — istek şeması değil, iş kuralı ihlali."""

    status_code = status.HTTP_400_BAD_REQUEST
    code = ErrorCode.VALIDATION_ERROR


class RateLimitedError(AppError):
    """Oran sınırı aşıldı (429)."""

    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    code = ErrorCode.RATE_LIMITED


class QuotaExceededAppError(AppError):
    """Planın aylık sorgu kotası doldu (402; aşım izni olmayan plan, E2.6)."""

    status_code = status.HTTP_402_PAYMENT_REQUIRED
    code = ErrorCode.QUOTA_EXCEEDED


class PlanLimitError(AppError):
    """Planın kaynak sınırı (ör. izlenen varlık) doldu (409, E2.6)."""

    status_code = status.HTTP_409_CONFLICT
    code = ErrorCode.PLAN_LIMIT


class PayloadTooLargeError(AppError):
    """Gönderilen dosya/gövde sınırı aşıyor (413)."""

    status_code = status.HTTP_413_CONTENT_TOO_LARGE
    code = ErrorCode.PAYLOAD_TOO_LARGE


class ServiceUnavailableError(AppError):
    """Bağımlı servis (Redis, kuyruk, depo) şu an yanıt vermiyor (503)."""

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = ErrorCode.SERVICE_UNAVAILABLE


_HTTP_STATUS_TO_CODE: dict[int, ErrorCode] = {
    status.HTTP_400_BAD_REQUEST: ErrorCode.VALIDATION_ERROR,
    status.HTTP_401_UNAUTHORIZED: ErrorCode.UNAUTHORIZED,
    status.HTTP_403_FORBIDDEN: ErrorCode.FORBIDDEN,
    status.HTTP_404_NOT_FOUND: ErrorCode.NOT_FOUND,
    status.HTTP_409_CONFLICT: ErrorCode.CONFLICT,
    status.HTTP_405_METHOD_NOT_ALLOWED: ErrorCode.METHOD_NOT_ALLOWED,
    status.HTTP_413_CONTENT_TOO_LARGE: ErrorCode.PAYLOAD_TOO_LARGE,
    status.HTTP_422_UNPROCESSABLE_CONTENT: ErrorCode.VALIDATION_ERROR,
    status.HTTP_429_TOO_MANY_REQUESTS: ErrorCode.RATE_LIMITED,
    status.HTTP_503_SERVICE_UNAVAILABLE: ErrorCode.SERVICE_UNAVAILABLE,
}


def _error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    details: list[dict[str, Any]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    payload = ErrorResponse(error=ErrorDetail(code=code, message=message, details=details))
    return JSONResponse(status_code=status_code, content=jsonable_encoder(payload), headers=headers)


def register_exception_handlers(app: FastAPI) -> None:
    """Uygulamaya tutarlı hata yakalayıcılarını kaydeder."""

    @app.exception_handler(AppError)
    async def _handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return _error_response(exc.status_code, exc.code, exc.message, exc.details, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return _error_response(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            ErrorCode.VALIDATION_ERROR,
            "İstek doğrulaması başarısız.",
            # ``input`` ve ``ctx`` geri yazılmaz: reddedilen değer parola ya da TCKN olabilir.
            [{"loc": list(e["loc"]), "msg": e["msg"], "type": e["type"]} for e in exc.errors()],
        )

    @app.exception_handler(StarletteHTTPException)
    async def _handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code = _HTTP_STATUS_TO_CODE.get(exc.status_code, ErrorCode.INTERNAL_ERROR)
        message = exc.detail if isinstance(exc.detail, str) else "HTTP hatası."
        return _error_response(
            exc.status_code, code, message, headers=dict(exc.headers) if exc.headers else None
        )

    @app.exception_handler(DecryptionError)
    async def _handle_decryption_error(_request: Request, exc: DecryptionError) -> JSONResponse:
        # Kapalı başarısız: veri açılmaz, ama sebep "beklenmeyen hata" diye gizlenmez.
        logger.error("sifre_cozulemedi", error=str(exc))
        return _error_response(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            ErrorCode.DATA_UNREADABLE,
            "Bu kayıt mevcut şifreleme anahtarıyla açılamıyor; anahtar ayarını denetleyin.",
        )

    @app.exception_handler(IntegrityError)
    async def _handle_integrity_error(_request: Request, exc: IntegrityError) -> JSONResponse:
        # Servisler çakışmayı önceden denetler; buraya yalnız eşzamanlı iki istek düşer.
        logger.warning("butunluk_cakismasi", error=type(exc.orig).__name__)
        return _error_response(
            status.HTTP_409_CONFLICT,
            ErrorCode.CONFLICT,
            "Kayıt aynı anda yapılan başka bir işlemle çakıştı; yenileyip tekrar deneyin.",
        )

    @app.exception_handler(RedisError)
    async def _handle_redis_error(_request: Request, exc: RedisError) -> JSONResponse:
        # Oturum iptali denetlenemiyorsa istek geçirilmez; istemci nedenini açıkça görür.
        logger.error("redis_ulasilamiyor", error=type(exc).__name__)
        return _error_response(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            ErrorCode.SERVICE_UNAVAILABLE,
            "Oturum doğrulama servisine ulaşılamıyor; birazdan yeniden deneyin.",
        )

    @app.exception_handler(DataError)
    async def _handle_data_error(_request: Request, exc: DataError) -> JSONResponse:
        logger.warning("gecersiz_veri", error=type(exc.orig).__name__)
        return _error_response(
            status.HTTP_400_BAD_REQUEST,
            ErrorCode.VALIDATION_ERROR,
            "Gönderilen değerlerden biri kaydedilemiyor (çok uzun ya da geçersiz karakter).",
        )

    @app.exception_handler(Exception)
    async def _handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.error("beklenmeyen_hata", error=str(exc), exc_info=exc)
        return _error_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            ErrorCode.INTERNAL_ERROR,
            "Beklenmeyen bir hata oluştu.",
        )
