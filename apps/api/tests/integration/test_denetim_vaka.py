"""Denetim 2026-12-30: eşzamanlı kararlar, saklama süresi ve ŞİB dayanağı.

Her test, denetimde bulunan bir hatayı yeniden üretir (bkz. ``docs/denetim-2026-12-30.md``).
"""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

pytestmark = pytest.mark.integration


class Api:
    def __init__(self, client: TestClient, slug: str) -> None:
        self.client = client
        email = f"u@{slug}.com"
        body = {"org_name": slug, "org_slug": slug, "email": email, "password": "sifre-12345"}
        assert client.post("/api/v1/auth/register", json=body).status_code == 201
        login = client.post("/api/v1/auth/login", json={"email": email, "password": "sifre-12345"})
        self.headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    def raw(self, method: str, path: str, **kwargs: Any) -> Any:
        return self.client.request(method, f"/api/v1{path}", headers=self.headers, **kwargs)

    def call(self, method: str, path: str, expect: int, **kwargs: Any) -> Any:
        response = self.raw(method, path, **kwargs)
        assert response.status_code == expect, response.text
        return response.json()

    def entity(self, name: str, schema: str) -> str:
        body = {"name": name, "schema_type": schema}
        return str(self.call("POST", "/entities", 201, json=body)["entity"]["id"])


def test_es_zamanli_ikinci_vaka_karari_eski_durumdan_cikmaz(
    api_client: TestClient, admin_database_url: str
) -> None:
    """Vaka kapatılırken gelen işlem kapanışı ezmez; yeni durumu görüp reddedilir."""
    api = Api(api_client, "vkilit")
    entity = api.entity("Kilit Ticaret A.Ş.", "Company")
    case = api.call(
        "POST", "/cases", 201, json={"entity_id": entity, "title": "Vaka", "severity": "high"}
    )
    engine = create_engine(admin_database_url)
    with ThreadPoolExecutor(1) as pool, engine.connect() as other:
        other.execute(
            text("UPDATE compliance_case SET status = 'closed' WHERE id = :i"), {"i": case["id"]}
        )
        late = pool.submit(
            api.raw,
            "POST",
            f"/cases/{case['id']}/actions",
            json={"action": "start_review"},
        )
        time.sleep(0.7)
        other.commit()
        response = late.result(timeout=20)
    engine.dispose()
    assert response.status_code == 409, response.text
    assert api.call("GET", f"/cases/{case['id']}", 200)["status"] == "closed"


def test_ayarli_saklama_suresi_ubo_ve_puan_kaydina_uygulanir(
    api_client: TestClient, admin_database_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from aegis_core.config import get_settings

    monkeypatch.setattr(get_settings(), "document_retention_years", 10)
    api = Api(api_client, "ayarlisure")
    entity = api.entity("Saklama Ticaret A.Ş.", "Company")
    owner = api.entity("Ali Veli", "Person")
    api.call("POST", f"/entities/{entity}/ubo", 201)
    api.call(
        "POST",
        f"/entities/{entity}/relationships",
        201,
        json={"source_entity_id": owner, "rel_type": "shareholder", "ownership_percent": 100},
    )
    api.call("POST", f"/reports/score/{entity}/snapshot", 201)
    engine = create_engine(admin_database_url)
    with engine.connect() as conn:
        for table in ("ubo_computation", "risk_score_snapshot"):
            years = conn.scalars(
                text(
                    f"SELECT extract(year FROM age(retention_until, created_at)) FROM {table} "
                    "WHERE entity_id = :e"
                ),
                {"e": entity},
            ).all()
            assert years, table
            assert all(y >= 9 for y in years), (table, years)
    engine.dispose()


def test_yonetici_dayanakli_kisi_sibde_sifir_pay_gorunmez(api_client: TestClient) -> None:
    api = Api(api_client, "sibpay")
    entity = api.entity("Dağınık Ortaklı A.Ş.", "Company")
    for i in range(5):
        body = {
            "source_entity_id": api.entity(f"Ortak Kişi{i}", "Person"),
            "rel_type": "shareholder",
            "ownership_percent": 20,
        }
        api.call("POST", f"/entities/{entity}/relationships", 201, json=body)
    manager = {"source_entity_id": api.entity("Ayşe Kaya", "Person"), "rel_type": "officer"}
    api.call("POST", f"/entities/{entity}/relationships", 201, json=manager)
    assert api.call("POST", f"/entities/{entity}/ubo", 201)["status"] == "determined"

    draft = api.call("POST", f"/entities/{entity}/sib-drafts", 201)
    notes = [k["ek_bilgi"] for k in draft["form"]["gercek_kisiler"]]
    assert len(notes) == 1
    assert "üst düzey yönetici" in notes[0]
    assert "%0" not in notes[0]
