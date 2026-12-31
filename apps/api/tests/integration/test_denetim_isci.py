"""Denetim 2026-12-30: işçi görevleri iz bırakmadan kaybolmaz, liste durumu dürüst raporlanır."""

from __future__ import annotations

import asyncio
import json
import os
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from aegis_core.config import get_settings
from aegis_core.screening.yente import DatasetInfo, YenteClient
from aegis_worker.tasks import sanctions, system
from aegis_worker.tasks.screening import _run_deep_screening

pytestmark = pytest.mark.integration


def _owner(client: TestClient, slug: str) -> tuple[str, dict[str, str]]:
    body = {
        "org_name": slug,
        "org_slug": slug,
        "email": f"u@{slug}.example",
        "password": "sifre-12345",
    }
    tenant = client.post("/api/v1/auth/register", json=body).json()["tenant_id"]
    login = client.post(
        "/api/v1/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    return tenant, {"Authorization": f"Bearer {login.json()['access_token']}"}


def _queued(client: TestClient, headers: dict[str, str], monkeypatch: pytest.MonkeyPatch) -> str:
    monkeypatch.setattr("aegis_api.queue.dispatch", lambda *_a, **_k: "id")
    response = client.post(
        "/api/v1/screenings/deep", json={"subject": {"name": "Deniz A.Ş."}}, headers=headers
    )
    assert response.status_code == 202, response.text
    return str(response.json()["id"])


def test_iscideki_beklenmeyen_hata_kaydi_basarisiz_yapar(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    tenant, headers = _owner(api_client, "isci1")
    screening = _queued(api_client, headers, monkeypatch)

    async def broken(*_a: Any, **_k: Any) -> Any:
        raise RuntimeError("beklenmeyen ic hata")

    monkeypatch.setattr(YenteClient, "match", broken)
    with pytest.raises(RuntimeError):
        asyncio.run(
            _run_deep_screening(
                tenant_id=uuid.UUID(tenant),
                screening_id=uuid.UUID(screening),
                identifiers={},
                actor_role="owner",
            )
        )
    row = api_client.get(f"/api/v1/screenings/{screening}", headers=headers).json()
    assert row["status"] == "failed"
    assert "ic hata" not in row["error"]


def test_kuyrukta_kalan_isler_kapatilir_yenilerine_dokunulmaz(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _tenant, headers = _owner(api_client, "isci2")
    old = _queued(api_client, headers, monkeypatch)
    new = _queued(api_client, headers, monkeypatch)
    batch = api_client.post(
        "/api/v1/batches",
        files={"file": ("l.csv", b"Unvan\nDeniz\n", "text/csv")},
        data={"mapping": json.dumps({"name": "Unvan"})},
        headers=headers,
    ).json()["id"]
    api_client.post(f"/api/v1/batches/{batch}/start", headers=headers)
    past = datetime.now(UTC) - timedelta(hours=5)
    engine = create_engine(os.environ["DATABASE_ADMIN_URL"])
    with engine.begin() as conn:
        params = {"past": past, "id": old, "batch": batch}
        conn.execute(text("UPDATE screening SET created_at = :past WHERE id = :id"), params)
        conn.execute(
            text("UPDATE screening_batch SET updated_at = :past WHERE id = :batch"), params
        )
    engine.dispose()
    resumed: list[str] = []
    monkeypatch.setattr(
        system.celery_app, "send_task", lambda _n, kwargs: resumed.append(kwargs["batch_id"])
    )
    totals = asyncio.run(system._sweep(datetime.now(UTC)))
    assert totals["failed_tenants"] == 0
    assert resumed == [batch]
    statuses = {
        item["id"]: item["status"]
        for item in api_client.get("/api/v1/screenings", headers=headers).json()["items"]
    }
    assert statuses == {old: "failed", new: "queued"}


class _Catalog:
    """yente kataloğu: MASAK kümesini "az önce indekslendi" diye bildirir."""

    def __init__(self, *_a: Any, **_k: Any) -> None: ...

    def catalog(self) -> list[DatasetInfo]:
        now = datetime.now(UTC)
        return [
            DatasetInfo(name=n, title=n, version="1", last_export=now, entity_count=None)
            for n in ("default", "masak_dondurma")
        ]

    def close(self) -> None: ...


def test_masak_kaynagi_bozulunca_esitleme_tamam_demez(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    _tenant, headers = _owner(api_client, "isci3")
    entities, source = tmp_path / "entities.ftm.json", tmp_path / "liste.csv"
    source.write_bytes("Adı Soyadı;Karar No\nŞahin Öztürk;1\n".encode("cp1254"))
    settings = get_settings().model_copy(
        update={"masak_source_path": str(source), "masak_entities_path": str(entities)}
    )
    monkeypatch.setattr(sanctions, "get_settings", lambda: settings)
    monkeypatch.setattr(sanctions, "SyncYenteClient", _Catalog)
    from aegis_worker import db as worker_db

    monkeypatch.setattr(worker_db, "_factory", None)
    monkeypatch.setattr(worker_db, "_engine", None)

    def masak_row() -> dict[str, Any]:
        rows = api_client.get("/api/v1/screenings/datasets", headers=headers).json()["datasets"]
        return next(row for row in rows if row["name"] == "masak_dondurma")

    assert sanctions.sync_sanctions_data()["ok"] is True
    assert (masak_row()["entity_count"], masak_row()["stale"]) == (1, False)

    # Kaynak düştü: eski liste durur, koşu "tamam" demez, liste yaşlandıkça bayat görünür.
    source.unlink()
    old = (datetime.now(UTC) - timedelta(days=3)).timestamp()
    os.utime(entities, (old, old))
    result = sanctions.sync_sanctions_data()
    assert result["ok"] is False
    assert "Kaynak dosya yok" in result["masak_error"]
    assert (masak_row()["entity_count"], masak_row()["stale"]) == (1, True)

    entities.unlink()
    sanctions.sync_sanctions_data()
    assert (masak_row()["entity_count"], masak_row()["stale"]) == (0, True)
