"""denetim sertlestirme: karar tasima, e-posta tekilligi, denetim izi TRUNCATE korumasi

Revision ID: 0018_denetim_sertlestirme
Revises: 0017_monitoring_run
Create Date: 2026-12-31

* ``match_candidate.carried_from_id``: karar bu koşuda verilmediyse kaynağı (ADR-0020).
* ``document.extraction_warnings``: çıkarımın uyarıları kullanıcıya ulaşsın.
* ``user_account``: e-posta küçük harfe indirilir, ``lower(email)`` tekil olur. Yalnız
  büyük/küçük harfle ayrılan iki hesap varsa migration **durur**; hangisinin kalacağına insan
  karar verir.
* ``audit_event``: satır tetikleyicisi TRUNCATE'i görmez; ifade tetikleyicisi eklenir.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0018_denetim_sertlestirme"
down_revision: str | None = "0017_monitoring_run"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("match_candidate", sa.Column("carried_from_id", sa.Uuid(), nullable=True))
    op.add_column(
        "document",
        sa.Column(
            "extraction_warnings",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )

    clash = op.get_bind().scalar(
        sa.text(
            "SELECT count(*) FROM (SELECT 1 FROM user_account "
            "GROUP BY lower(btrim(email)) HAVING count(*) > 1) t"
        )
    )
    if clash:
        raise RuntimeError(
            f"{clash} e-posta adresi yalnız büyük/küçük harfle ayrılan birden çok hesapta. "
            "Hesapları birleştirip migration'ı yeniden çalıştırın."
        )
    op.execute(
        "UPDATE user_account SET email = lower(btrim(email)) WHERE email <> lower(btrim(email))"
    )
    op.create_index(
        "uq_user_account_email_lower", "user_account", [sa.text("lower(email)")], unique=True
    )

    op.execute(
        "CREATE OR REPLACE FUNCTION audit_event_no_truncate() RETURNS trigger "
        "LANGUAGE plpgsql AS $$ BEGIN "
        "RAISE EXCEPTION 'audit_event salt-eklemedir; TRUNCATE yasak'; END $$"
    )
    op.execute(
        "CREATE TRIGGER trg_audit_event_no_truncate BEFORE TRUNCATE ON audit_event "
        "FOR EACH STATEMENT EXECUTE FUNCTION audit_event_no_truncate()"
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_audit_event_no_truncate ON audit_event")
    op.execute("DROP FUNCTION IF EXISTS audit_event_no_truncate()")
    op.drop_index("uq_user_account_email_lower", table_name="user_account")
    op.drop_column("document", "extraction_warnings")
    op.drop_column("match_candidate", "carried_from_id")
