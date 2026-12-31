"""Entegrasyon testleri için gerçek üyelik: istenen roldeki kullanıcıyı açar, jetonunu verir.

Sunucu rolü ve üyeliği her istekte veritabanından okur; yalnız imzalı jeton yetmez.
"""

from __future__ import annotations

import os
import uuid

from sqlalchemy import create_engine, text

from aegis_core.models import Role
from aegis_core.security.tokens import create_access_token


def uye_ac(tenant_id: str | uuid.UUID, role: str) -> uuid.UUID:
    """Kiracıya ``role`` rolünde etkin bir üye ekler ve kullanıcı kimliğini döndürür."""
    user_id = uuid.uuid4()
    engine = create_engine(os.environ["DATABASE_ADMIN_URL"])
    try:
        with engine.begin() as conn:
            conn.execute(
                text("INSERT INTO user_account (id, email, full_name) VALUES (:id, :email, :name)"),
                {"id": user_id, "email": f"{user_id.hex}@test-uye.example", "name": f"Test {role}"},
            )
            conn.execute(
                text(
                    "INSERT INTO membership (id, user_id, organization_id, role) "
                    "VALUES (:id, :user, :org, :role)"
                ),
                {
                    "id": uuid.uuid4(),
                    "user": user_id,
                    "org": str(tenant_id),
                    "role": Role(role).name,
                },
            )
    finally:
        engine.dispose()
    return user_id


def uye_token(tenant_id: str | uuid.UUID, role: str) -> str:
    """``role`` rolünde yeni bir üyenin erişim jetonu."""
    return create_access_token(
        user_id=uye_ac(tenant_id, role),
        tenant_id=uuid.UUID(str(tenant_id)),
        role=role,
        secret=os.environ["AUTH_SECRET"],
        expires_in_minutes=60,
    )
