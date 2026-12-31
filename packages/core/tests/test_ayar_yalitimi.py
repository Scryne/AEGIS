"""Testler geliştiricinin ``.env`` dosyasından gerçek anahtar okumamalı (kök ``conftest.py``)."""

from __future__ import annotations

from pathlib import Path

import pytest

from aegis_core.config import Settings


def test_env_dosyasindaki_anahtarlar_testlere_sizmaz(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fields = ("smtp_host", "smtp_username", "smtp_password", "sentry_dsn", "auth_secret")
    (tmp_path / ".env").write_text(
        "\n".join(f"{name.upper()}=sizinti" for name in fields), encoding="utf-8"
    )
    monkeypatch.chdir(tmp_path)
    settings = Settings()
    assert {name: getattr(settings, name) for name in fields} == dict.fromkeys(fields)


def test_depo_kokundeki_env_okunmaz() -> None:
    """Kökte ``.env`` olan makinede de aynı: hiçbir gizli alan dolu gelmez."""
    settings = Settings()
    secret = [n for n in Settings.model_fields if n.endswith(("_password", "_token", "_dsn"))]
    secret += ["object_storage_access_key_id", "object_storage_secret_access_key", "smtp_username"]
    assert [name for name in secret if getattr(settings, name)] == []
