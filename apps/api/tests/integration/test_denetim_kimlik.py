"""Denetim 2026-12-30: oturum, parola sıfırlama ve ekip yollarının geri dönüş testleri."""

from __future__ import annotations

import asyncio
import os
import re
import uuid
from typing import Any

import httpx
import pytest
from aegis_test_uyelik import uye_token
from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError as RedisConnectionError
from sqlalchemy import create_engine, text

from aegis_api.routers.v1 import members
from aegis_core.config import get_settings
from aegis_core.notifications.email import OutgoingEmail

pytestmark = pytest.mark.integration

PASSWORD = "sifre-12345"


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _register(client: TestClient, slug: str, email: str) -> str:
    body = {"org_name": slug, "org_slug": slug, "email": email, "password": PASSWORD}
    response = client.post("/api/v1/auth/register", json=body)
    assert response.status_code == 201, response.text
    return str(response.json()["tenant_id"])


def _login(client: TestClient, email: str, password: str = PASSWORD) -> httpx.Response:
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def _me(client: TestClient, token: str) -> httpx.Response:
    return client.get("/api/v1/auth/me", headers=_auth(token))


def _reset(client: TestClient, token: str, password: str) -> httpx.Response:
    body = {"token": token, "new_password": password}
    return client.post("/api/v1/auth/password-reset/confirm", json=body)


def test_eposta_buyuk_kucuk_harfe_duyarsiz(api_client: TestClient) -> None:
    _register(api_client, "harf-a", "Ali.Can@Harf.example")
    assert _login(api_client, "ali.can@harf.example").status_code == 200
    body = {
        "org_name": "b",
        "org_slug": "harf-b",
        "email": "ALI.CAN@harf.example",
        "password": PASSWORD,
    }
    assert api_client.post("/api/v1/auth/register", json=body).status_code == 409


def test_sifirlama_baglantisi_tek_kullanimlik_ve_oturumlari_kapatir(
    api_client: TestClient,
) -> None:
    email = "s@tek.example"
    _register(api_client, "tek", email)
    old = _login(api_client, email).json()
    request = {"email": email}
    first, second = (
        api_client.post("/api/v1/auth/password-reset/request", json=request).json()["reset_token"]
        for _ in range(2)
    )
    assert _reset(api_client, first, "yeni-parola-1").status_code == 204
    # Aynı bağlantı da, ondan önce istenmiş diğer bağlantı da artık geçmez.
    assert _reset(api_client, first, "saldirgan-1").status_code == 400
    assert _reset(api_client, second, "saldirgan-2").status_code == 400

    assert _me(api_client, old["access_token"]).status_code == 401
    refresh = {"refresh_token": old["refresh_token"]}
    assert api_client.post("/api/v1/auth/refresh", json=refresh).status_code == 401
    fresh = _login(api_client, email, "yeni-parola-1")
    assert _me(api_client, fresh.json()["access_token"]).status_code == 200


def test_sifirlama_jetonu_yalniz_gelistirmede_doner_eposta_yanittan_sonra_gider(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    sent: list[OutgoingEmail] = []

    class Sender:
        configured = True

        async def send(self, message: OutgoingEmail) -> None:
            sent.append(message)

    monkeypatch.setattr("aegis_api.routers.v1.auth.default_sender", lambda _s: Sender())
    _register(api_client, "staging", "s@staging.example")
    staging = get_settings().model_copy(update={"environment": "staging"})
    app: Any = api_client.app
    app.dependency_overrides[get_settings] = lambda: staging
    try:
        response = api_client.post(
            "/api/v1/auth/password-reset/request", json={"email": "s@staging.example"}
        )
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 202
    assert response.json()["reset_token"] is None
    (mail,) = sent
    assert re.search(r"/reset-password\?token=\S+", mail.body)


def test_rol_dusurme_ve_hesap_kapatma_hemen_etkili(api_client: TestClient) -> None:
    tenant = _register(api_client, "hemen", "s@hemen.example")
    owner = _login(api_client, "s@hemen.example").json()["access_token"]
    other = uye_token(tenant, "owner")
    uid = _me(api_client, other).json()["id"]
    body = {"role": "auditor"}
    assert (
        api_client.patch(f"/api/v1/members/{uid}", json=body, headers=_auth(owner)).status_code
        == 200
    )
    # Eski jeton hâlâ "owner" diyor; sunucu üyeliğe bakar.
    assert _me(api_client, other).json()["role"] == "auditor"
    invite = {"email": "x@hemen.example", "role": "owner"}
    assert api_client.post("/api/v1/members", json=invite, headers=_auth(other)).status_code == 403

    engine = create_engine(os.environ["DATABASE_ADMIN_URL"])
    with engine.begin() as conn:
        conn.execute(text("UPDATE user_account SET is_active = false WHERE id = :id"), {"id": uid})
    engine.dispose()
    assert _me(api_client, other).status_code == 401


def test_baska_kurumun_jetonuyla_uyelik_uydurulamaz(api_client: TestClient) -> None:
    _register(api_client, "gercek", "s@gercek.example")
    tenant_b = _register(api_client, "yabanci", "s@yabanci.example")
    uid = _me(api_client, _login(api_client, "s@gercek.example").json()["access_token"]).json()[
        "id"
    ]
    from aegis_core.security.tokens import create_access_token

    forged = create_access_token(
        user_id=uuid.UUID(uid),
        tenant_id=uuid.UUID(tenant_b),
        role="owner",
        secret=os.environ["AUTH_SECRET"],
        expires_in_minutes=5,
    )
    assert _me(api_client, forged).status_code == 401


def test_redis_yokken_acik_503(api_client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _register(api_client, "redissiz", "s@redissiz.example")
    token = _login(api_client, "s@redissiz.example").json()["access_token"]

    async def down(*_a: Any, **_k: Any) -> bool:
        raise RedisConnectionError("Error 111 connecting to gizli-redis:6379")

    monkeypatch.setattr("aegis_api.dependencies.is_token_revoked", down)
    response = _me(api_client, token)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "service_unavailable"
    assert "gizli-redis" not in response.text


def _concurrently(client: TestClient, calls: list[tuple[str, str, str, Any]]) -> list[int]:
    """İstekleri aynı olay döngüsünde, uygulamaya doğrudan ve aynı anda gönderir."""

    async def run() -> list[int]:
        transport = httpx.ASGITransport(app=client.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as http:
            responses = await asyncio.gather(
                *(http.request(m, p, headers=_auth(t), json=b) for m, p, t, b in calls)
            )
        return sorted(response.status_code for response in responses)

    assert client.portal is not None
    return client.portal.call(run)


def test_eszamanli_iki_sahip_dusurme_kurumu_sahipsiz_birakmaz(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Rol her istekte veritabanından okunur: biri ötekinden önce biterse ikinci istek kilide
    # varmadan 403 alır. Yarışı sınamak için ikisi de yetkiyi geçip kilidin önünde buluşur.
    real_lock = members._lock_team
    arrived: list[None] = []
    both = asyncio.Event()

    async def lock_together(session: Any, principal: Any) -> None:
        arrived.append(None)
        if len(arrived) == 2:
            both.set()
        await asyncio.wait_for(both.wait(), timeout=10)
        await real_lock(session, principal)

    monkeypatch.setattr(members, "_lock_team", lock_together)
    tenant = _register(api_client, "yaris", "s@yaris.example")
    a = _login(api_client, "s@yaris.example").json()["access_token"]
    b = uye_token(tenant, "owner")
    id_a, id_b = (_me(api_client, t).json()["id"] for t in (a, b))
    role = {"role": "analyst"}
    statuses = _concurrently(
        api_client,
        [
            ("PATCH", f"/api/v1/members/{id_b}", a, role),
            ("PATCH", f"/api/v1/members/{id_a}", b, role),
        ],
    )
    assert len(arrived) == 2
    assert statuses == [200, 400]


def test_eszamanli_ayni_davet_500_olmaz(api_client: TestClient) -> None:
    _register(api_client, "davet-yaris", "s@dy.example")
    token = _login(api_client, "s@dy.example").json()["access_token"]
    invite = {"email": "yeni@dy.example", "role": "analyst"}
    statuses = _concurrently(api_client, [("POST", "/api/v1/members", token, invite)] * 2)
    assert statuses == [201, 409]


def test_istek_kimligi_ve_hazirlik_ucu_sizdirmaz(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    ok = api_client.get("/healthz", headers={"X-Request-ID": "abc-123"})
    assert ok.headers["X-Request-ID"] == "abc-123"
    long = api_client.get("/healthz", headers={"X-Request-ID": "a" * 5000})
    assert len(long.headers["X-Request-ID"]) == 32

    class Broken:
        def connect(self) -> Any:
            raise OSError("db.ic-ag.example:5432 baglanti reddedildi")

    monkeypatch.setattr(api_client.app.state, "engine", Broken())  # type: ignore[attr-defined]
    ready = api_client.get("/readyz")
    assert ready.status_code == 503
    assert "ic-ag" not in ready.text
