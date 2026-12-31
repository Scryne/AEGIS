"""Kimlik doğrulama servisi: kayıt, giriş, üyelik çözümleme, parola değiştirme.

organization/user/membership kimlik (kontrol düzlemi) tablolarıdır; RLS'siz olup
kayıt/giriş öncesi *tenant bağlamı olmadan* (no-tenant session) sorgulanır (ADR-0002).
"""

from __future__ import annotations

import hmac
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from aegis_core.models import Membership, Organization, Role, User
from aegis_core.security.emails import normalize_email
from aegis_core.security.passwords import hash_password, verify_password
from aegis_core.security.tokens import password_fingerprint

_dummy_hash_cache: str | None = None


def _dummy_hash() -> str:
    """Kullanıcı bulunamadığında da özet doğrulaması koşmak için sabit özet.

    E-posta var/yok durumları arasındaki yanıt süresi farkını (kullanıcı
    numaralandırma yan-kanalı) kapatır. İlk çağrıda üretilir, sonra önbellekte.
    """
    global _dummy_hash_cache
    if _dummy_hash_cache is None:
        _dummy_hash_cache = hash_password("aegis-timing-equalizer")
    return _dummy_hash_cache


class EmailAlreadyExistsError(Exception):
    """Bu e-posta ile bir kullanıcı zaten var."""


class SlugAlreadyExistsError(Exception):
    """Bu slug ile bir organizasyon zaten var."""


async def register(
    session: AsyncSession,
    *,
    org_name: str,
    org_slug: str,
    email: str,
    password: str,
    full_name: str | None = None,
) -> tuple[User, Membership]:
    """Yeni bir organizasyon + **owner** kullanıcı + üyelik oluşturur."""
    email = normalize_email(email)
    existing_user = await get_user_by_email(session, email)
    if existing_user is not None:
        raise EmailAlreadyExistsError(email)
    existing_org: Organization | None = await session.scalar(
        select(Organization).where(Organization.slug == org_slug)
    )
    if existing_org is not None:
        raise SlugAlreadyExistsError(org_slug)

    organization = Organization(name=org_name, slug=org_slug)
    session.add(organization)
    await session.flush()

    user = User(email=email, full_name=full_name, hashed_password=hash_password(password))
    session.add(user)
    await session.flush()

    membership = Membership(user_id=user.id, organization_id=organization.id, role=Role.OWNER)
    session.add(membership)
    await session.flush()
    return user, membership


async def authenticate(
    session: AsyncSession, *, email: str, password: str
) -> tuple[User, Membership] | None:
    """E-posta/parola doğrular; başarılıysa (kullanıcı, üyelik) döndürür.

    Pasif (``is_active=False``) kullanıcılar da parola doğru olsa bile reddedilir;
    çağırana tüm başarısızlıklar tek tip ``None`` döner (bilgi sızdırmaz).
    """
    user = await get_user_by_email(session, email)
    if user is None or user.hashed_password is None:
        verify_password(password, _dummy_hash())
        return None
    if not verify_password(password, user.hashed_password):
        return None
    if not user.is_active:
        return None
    membership = await get_membership(session, user.id)
    if membership is None:
        return None
    return user, membership


async def get_membership(session: AsyncSession, user_id: uuid.UUID) -> Membership | None:
    """Kullanıcının (tek) üyeliğini döndürür (Phase 1: kullanıcı başına bir ofis)."""
    membership: Membership | None = await session.scalar(
        select(Membership).where(Membership.user_id == user_id)
    )
    return membership


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    """E-postaya göre kullanıcı döndürür (büyük-küçük harf duyarsız)."""
    user: User | None = await session.scalar(
        select(User).where(func.lower(User.email) == normalize_email(email))
    )
    return user


async def current_role(
    session: AsyncSession, *, user_id: uuid.UUID, tenant_id: uuid.UUID
) -> Role | None:
    """Kullanıcının bu kurumdaki **şu anki** rolü; üyeliği yok ya da hesabı kapalıysa ``None``."""
    role: Role | None = await session.scalar(
        select(Membership.role)
        .join(User, User.id == Membership.user_id)
        .where(
            Membership.user_id == user_id,
            Membership.organization_id == tenant_id,
            User.is_active.is_(True),
        )
    )
    return role


async def reset_password(
    session: AsyncSession, *, user_id: uuid.UUID, fingerprint: str, secret: str, new_password: str
) -> bool:
    """Sıfırlama/davet jetonuyla parolayı yazar; jeton bir kez kullanılabilir.

    Jeton, üretildiği andaki parolanın parmak izini taşır: parola değişince (bu jetonla ya da
    başka yolla) eski bağlantıların hepsi geçersiz olur. Satır kilidi eşzamanlı iki kullanımı
    sıraya koyar. Kullanıcı yoksa ya da jeton eskimişse ``False``.
    """
    user: User | None = await session.get(
        User, user_id, with_for_update=True, populate_existing=True
    )
    if user is None or not hmac.compare_digest(
        fingerprint,
        password_fingerprint(user_id=user.id, hashed_password=user.hashed_password, secret=secret),
    ):
        return False
    user.hashed_password = hash_password(new_password)
    await session.flush()
    return True
