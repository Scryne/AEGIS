"""Çıkışın sunucuda oturumu kapatması, kapalı kayıt ve panel grafiklerinin sayımı."""

from __future__ import annotations

import json
import uuid
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from aegis_core.config import get_settings
from aegis_core.screening.yente import YenteClient
from aegis_core.security.tokens import create_refresh_token

pytestmark = pytest.mark.integration

PAROLA = "sifre-12345"


def _kurum(client: TestClient, slug: str) -> str:
    email = f"u@{slug}.com"
    body = {"org_name": slug, "org_slug": slug, "email": email, "password": PAROLA}
    assert client.post("/api/v1/auth/register", json=body).status_code == 201
    return email


def _giris(client: TestClient, email: str) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": PAROLA})
    assert response.status_code == 200, response.text
    return dict(response.json())


def _me(client: TestClient, access: str) -> int:
    return client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"}).status_code


def test_cikis_yalniz_o_oturumu_sunucuda_kapatir(api_client: TestClient) -> None:
    email = _kurum(api_client, "cikis1")
    bu, oteki = _giris(api_client, email), _giris(api_client, email)
    yenilenen = api_client.post(
        "/api/v1/auth/refresh", json={"refresh_token": bu["refresh_token"]}
    ).json()["access_token"]
    assert _me(api_client, yenilenen) == 200

    cikis = api_client.post("/api/v1/auth/logout", json={"refresh_token": bu["refresh_token"]})
    assert cikis.status_code == 204

    # Kopyalanmış jetonlar da düşer: ilk erişim jetonu, yenilemeyle alınan ve yenileme jetonu.
    assert _me(api_client, bu["access_token"]) == 401
    assert _me(api_client, yenilenen) == 401
    tekrar = api_client.post("/api/v1/auth/refresh", json={"refresh_token": bu["refresh_token"]})
    assert tekrar.status_code == 401
    # Diğer cihazdaki oturum sürer ve yeni giriş yapılabilir.
    assert _me(api_client, oteki["access_token"]) == 200
    assert _me(api_client, _giris(api_client, email)["access_token"]) == 200


def test_cikis_gecersiz_ve_eski_jeton(api_client: TestClient) -> None:
    email = _kurum(api_client, "cikis2")
    oturum = _giris(api_client, email)
    for jeton in ("bozuk", oturum["access_token"]):
        yanit = api_client.post("/api/v1/auth/logout", json={"refresh_token": jeton})
        assert yanit.status_code == 204
    assert _me(api_client, oturum["access_token"]) == 200

    # Oturum kimliği taşımayan eski jeton: hangi oturum olduğu bilinmez, hepsi kapanır.
    me = api_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {oturum['access_token']}"}
    ).json()
    eski = create_refresh_token(
        user_id=uuid.UUID(me["id"]),
        tenant_id=uuid.UUID(me["tenant_id"]),
        role="owner",
        secret=str(get_settings().auth_secret),
        expires_in_days=1,
    )
    assert api_client.post("/api/v1/auth/logout", json={"refresh_token": eski}).status_code == 204
    assert _me(api_client, oturum["access_token"]) == 401


def test_kayit_varsayilan_kapali(api_client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "self_registration_enabled", False)
    body = {"org_name": "k", "org_slug": "kapali", "email": "u@kapali.com", "password": PAROLA}
    yanit = api_client.post("/api/v1/auth/register", json=body)
    assert yanit.status_code == 403
    assert "kapalı" in yanit.json()["error"]["message"]
    giris = {"email": "u@kapali.com", "password": PAROLA}
    assert api_client.post("/api/v1/auth/login", json=giris).status_code == 401


def _motor(client: TestClient, adaylar: dict[str, str], yanitsiz: str | None = None) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        yanit = {}
        for key, query in json.loads(request.content)["queries"].items():
            adlar = " ".join(query["properties"].get("name", []))
            if yanitsiz and yanitsiz in adlar:
                continue
            yanit[key] = {
                "status": 200,
                "results": [
                    {
                        "id": kimlik,
                        "caption": ad,
                        "schema": "Company",
                        "score": 0.95,
                        "match": True,
                        "datasets": ["default"],
                        "properties": {"topics": ["sanction"]},
                    }
                    for ad, kimlik in adaylar.items()
                    if ad in adlar
                ],
            }
        return httpx.Response(200, json={"responses": yanit})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://yente")
    client.app.state.yente_client = YenteClient("http://yente", client=http)  # type: ignore[attr-defined]


def test_panel_dagilimi_sonuc_vermeyeni_temiz_saymaz(api_client: TestClient) -> None:
    email = _kurum(api_client, "dagilim")
    headers = {"Authorization": f"Bearer {_giris(api_client, email)['access_token']}"}

    def call(method: str, path: str, expect: int, **kwargs: Any) -> Any:
        response = api_client.request(method, f"/api/v1{path}", headers=headers, **kwargs)
        assert response.status_code == expect, response.text
        return response.json()

    def kayit(ad: str, tur: str = "Company") -> str:
        body = {"name": ad, "schema_type": tur}
        return str(call("POST", "/entities", 201, json=body)["entity"]["id"])

    def dagilim() -> dict[str, int]:
        durum = call("GET", "/screenings/activity", 200)["entities"]
        assert durum["total"] == sum(n for ad, n in durum.items() if ad != "total")
        return {ad: n for ad, n in durum.items() if n and ad != "total"}

    temiz, arizali = kayit("Zeytindalı Gıda"), kayit("Yelkovan Medikal")
    bekleyen, elenen = kayit("Karaçalı Maden"), kayit("Ebruli Tekstil")
    ortak = kayit("Deniz Örengüç", "Person")
    call(
        "POST",
        f"/entities/{temiz}/relationships",
        201,
        json={"source_entity_id": ortak, "rel_type": "officer"},
    )
    assert dagilim() == {"unscreened": 5}

    _motor(api_client, {"Karaçalı": "K-1", "Ebruli": "E-1"}, yanitsiz="Yelkovan")
    call("POST", f"/screenings/from-entity/{temiz}", 201)
    call("POST", f"/screenings/from-entity/{arizali}", 502)
    call("POST", f"/screenings/from-entity/{bekleyen}", 201)
    kosu = call("POST", f"/screenings/from-entity/{elenen}", 201)
    # Ortak, şirketin dosyasında tarandı: "hiç taranmadı" sayılmaz.
    assert dagilim() == {"clear": 2, "no_result": 1, "pending": 2}

    aday = f"/screenings/{kosu['id']}/candidates/{kosu['candidates'][0]['id']}/decision"
    call("POST", aday, 200, json={"decision": "dismissed", "note": "Vergi numarası farklı."})
    assert dagilim() == {"clear": 2, "no_result": 1, "pending": 1, "dismissed": 1}
    call("POST", aday, 200, json={"decision": "confirmed"})
    assert dagilim() == {"clear": 2, "no_result": 1, "pending": 1, "confirmed": 1}

    gunler = call("GET", "/screenings/activity?days=7", 200)["daily"]
    assert len(gunler) == 7
    assert [g["day"] for g in gunler] == sorted(g["day"] for g in gunler)
    assert (gunler[-1]["total"], gunler[-1]["failed"]) == (4, 1)
    assert sum(g["total"] for g in gunler[:-1]) == 0
    call("GET", "/screenings/activity?days=0", 422)
