"""Denetim 2026-12-30: kütük, birleştirme, toplu iş ve kuyruk yollarının geri dönüş testleri.

Her test, denetimde bulunan bir hatayı yeniden üretir (bkz. ``docs/denetim-2026-12-30.md``).
"""

from __future__ import annotations

import json
import uuid
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError

from aegis_core.screening.yente import YenteClient

pytestmark = pytest.mark.integration

VKN_A = "4840847211"
VKN_B = "1234567891"
TCKN = "10000000146"


def _hit(external_id: str, caption: str, score: float = 0.95) -> dict[str, Any]:
    return {
        "id": external_id,
        "caption": caption,
        "schema": "Company",
        "score": score,
        "match": True,
        "datasets": ["default"],
        "properties": {"topics": ["sanction"]},
    }


def _install(client: TestClient, hits: dict[str, dict[str, Any]], skip: str | None = None) -> None:
    """Adında ``hits`` anahtarı geçen özneye o aday döner; ``skip`` geçen özne yanıtta yer almaz."""

    def handler(request: httpx.Request) -> httpx.Response:
        responses = {}
        for key, query in json.loads(request.content)["queries"].items():
            names = " ".join(query["properties"].get("name", []))
            if skip and skip in names:
                continue
            found = [hit for word, hit in hits.items() if word in names]
            responses[key] = {"status": 200, "results": found}
        return httpx.Response(200, json={"responses": responses})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://yente")
    client.app.state.yente_client = YenteClient("http://yente", client=http)  # type: ignore[attr-defined]


class Api:
    def __init__(self, client: TestClient, slug: str) -> None:
        self.client = client
        email = f"u@{slug}.com"
        body = {"org_name": slug, "org_slug": slug, "email": email, "password": "sifre-12345"}
        assert client.post("/api/v1/auth/register", json=body).status_code == 201
        login = client.post("/api/v1/auth/login", json={"email": email, "password": "sifre-12345"})
        self.headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    def call(self, method: str, path: str, expect: int, **kwargs: Any) -> Any:
        response = self.client.request(method, f"/api/v1{path}", headers=self.headers, **kwargs)
        assert response.status_code == expect, response.text
        return response.json() if response.content else None

    def entity(self, name: str, schema: str = "Company", **extra: Any) -> str:
        body = {"name": name, "schema_type": schema, **extra}
        return str(self.call("POST", "/entities", 201, json=body)["entity"]["id"])

    def link(self, source: str, target: str, expect: int = 201, **extra: Any) -> Any:
        body = {"source_entity_id": source, "rel_type": "officer", **extra}
        return self.call("POST", f"/entities/{target}/relationships", expect, json=body)

    def risk_codes(self, entity_id: str) -> set[str]:
        risk = self.call("GET", f"/reports/risk/{entity_id}", 200)
        return {finding["code"] for finding in risk["findings"]}


# ── Birleştirme ──────────────────────────────────────────────────────────────


def test_birlestirme_onayli_eslesmeyi_ve_izlemeyi_hedefe_tasir(api_client: TestClient) -> None:
    api = Api(api_client, "birles1")
    source = api.entity("Karanlık Lojistik Ltd", tax_number=VKN_A)
    target = api.entity("Karanlık Lojistik Limited", mersis_number="0484084721100015")
    api.call("PUT", f"/entities/{source}/monitoring", 200, json={"monitored": True})
    _install(api_client, {"Karanlık": _hit("NK-1", "Karanlık Lojistik")})
    run = api.call("POST", f"/screenings/from-entity/{source}", 201)
    api.call(
        "POST",
        f"/screenings/{run['id']}/candidates/{run['candidates'][0]['id']}/decision",
        200,
        json={"decision": "confirmed", "note": "Kimlik doğrulandı."},
    )
    before = api.risk_codes(source)

    # Kaynağın vergi no'su hedefe geçer; tekil kısıt 500 üretmez.
    merged = api.call(
        "POST", f"/entities/{target}/merge", 200, json={"source_entity_id": source, "note": "aynı"}
    )
    assert merged["tax_number"] == VKN_A
    assert merged["monitored"] is True
    assert api.call("GET", f"/entities/{source}", 200)["monitored"] is False
    assert api.risk_codes(target) >= {code for code in before if "sanction" in code}
    assert any("sanction" in code for code in api.risk_codes(target))
    moved = api.call("GET", f"/screenings/{run['id']}", 200)
    assert moved["entity_id"] == target

    # Birleşmiş kayıt düzenlenemez, taranamaz, yeniden hedef olamaz.
    api.call("PATCH", f"/entities/{source}", 409, json={"changes": {"country": "TR"}})
    api.call("POST", f"/screenings/from-entity/{source}", 409)
    third = api.entity("Üçüncü Şirket")
    api.call(
        "POST", f"/entities/{source}/merge", 409, json={"source_entity_id": third, "note": "x"}
    )
    assert api.call("GET", "/audit/verify", 200)["ok"] is True


def test_birlestirme_kendine_ve_tekrar_eden_bag_uretmez(api_client: TestClient) -> None:
    api = Api(api_client, "birles2")
    source, target = api.entity("Bir A.Ş."), api.entity("İki A.Ş.")
    person = api.entity("Ayşe Kaya", "Person")
    api.link(person, source)
    api.link(person, target)
    api.link(source, target)
    api.call("POST", f"/entities/{target}/merge", 200, json={"source_entity_id": source})
    links = api.call("GET", f"/entities/{target}/relationships", 200)
    assert [(link["source_entity_id"], link["target_entity_id"]) for link in links] == [
        (person, target)
    ]


def test_birlestirmede_farkli_vergi_no_tutarsizlik_birakir(api_client: TestClient) -> None:
    api = Api(api_client, "birles3")
    source = api.entity("Aynı Ad A.Ş.", tax_number=VKN_A)
    target = api.entity("Aynı Ad A.Ş.", tax_number=VKN_B)
    api.call("POST", f"/entities/{target}/merge", 200, json={"source_entity_id": source})
    found = api.call("GET", f"/entities/{target}/discrepancies", 200)
    assert [(d["attribute_name"], d["observed_value"]) for d in found] == [("taxNumber", VKN_A)]


# ── Kütük yazımı ─────────────────────────────────────────────────────────────


def test_ayni_kimlik_numarasi_409_uzun_deger_4xx(api_client: TestClient) -> None:
    api = Api(api_client, "kutuk1")
    first = api.entity("Bir A.Ş.", tax_number=VKN_A)
    body = {"name": "İki A.Ş.", "schema_type": "Company", "tax_number": VKN_A}
    conflict = api.call("POST", "/entities", 409, json=body)
    assert "Bir A.Ş." in conflict["error"]["message"]
    assert conflict["error"]["details"] == [{"entity_id": first}]
    response = api_client.post(
        "/api/v1/entities", json={**body, "tax_number": "9" * 40}, headers=api.headers
    )
    assert response.status_code in (400, 422)
    api.entity("Ali Can", "Person", national_id=TCKN)
    api.call(
        "POST",
        "/entities",
        409,
        json={"name": "Ali Can", "schema_type": "Person", "national_id": TCKN},
    )


def test_guncelleme_bilinmeyen_alani_reddeder_eskisini_gecersiz_kilar(
    api_client: TestClient,
) -> None:
    api = Api(api_client, "kutuk2")
    entity = api.entity("Bir A.Ş.", address="Eski Mah. No:1")
    response = api_client.patch(
        f"/api/v1/entities/{entity}", json={"changes": {"adres": "x"}}, headers=api.headers
    )
    assert response.status_code in (400, 422)
    api.call("PATCH", f"/entities/{entity}", 200, json={"changes": {"address": "Yeni Cad. No:9"}})
    rows = api.call("GET", f"/entities/{entity}/attributes", 200)
    current = [r["value"] for r in rows if r["name"] == "address" and r["is_current"]]
    assert current == ["Yeni Cad. No:9"]
    assert len([r for r in rows if r["name"] == "address"]) == 2


def test_arama_jokeri_harf_sayar_ve_toplam_suzulur(api_client: TestClient) -> None:
    api = Api(api_client, "kutuk3")
    for name in ("Deniz A.Ş.", "Dağ A.Ş.", "Ova A.Ş."):
        api.entity(name)
    page = api.call("GET", "/entities", 200, params={"q": "deniz", "limit": 1})
    assert (page["total"], len(page["items"])) == (1, 1)
    assert api.call("GET", "/entities", 200, params={"q": "%"})["total"] == 0
    assert api.call("GET", "/entities", 200, params={"schema_type": "Person"})["total"] == 0


def test_ayni_bag_farkli_payla_sessizce_yutulmaz(api_client: TestClient) -> None:
    api = Api(api_client, "kutuk4")
    owner, target = api.entity("Ayşe Kaya", "Person"), api.entity("Bir A.Ş.")
    share = {"rel_type": "shareholder"}
    api.link(owner, target, **share)
    assert api.link(owner, target, ownership_percent=30, **share)["ownership_percent"] == 30
    api.link(owner, target, 409, ownership_percent=60, **share)
    # Bitişi başlangıcından önce olan bağ girdisi reddedilir.
    other = api.entity("Can Demir", "Person")
    body = {
        "source_entity_id": other,
        "rel_type": "officer",
        "start_date": "2026-05-01",
        "end_date": "2026-01-01",
    }
    response = api_client.post(
        f"/api/v1/entities/{target}/relationships", json=body, headers=api.headers
    )
    assert response.status_code in (400, 422)


def test_bag_baska_varligin_yolundan_silinemez(api_client: TestClient) -> None:
    api = Api(api_client, "kutuk5")
    person, target = api.entity("Ayşe Kaya", "Person"), api.entity("Bir A.Ş.")
    stranger = api.entity("Yabancı A.Ş.")
    link = api.link(person, target)["id"]
    api.call("DELETE", f"/entities/{stranger}/relationships/{link}", 404)
    api.call("DELETE", f"/entities/{target}/relationships/{link}", 204)


def test_iki_kayda_uyan_tanimlayicilar_belirsiz_sayilir(api_client: TestClient) -> None:
    api = Api(api_client, "kutuk6")
    a = api.entity("Bir A.Ş.", tax_number=VKN_A)
    b = api.entity("İki A.Ş.", mersis_number="0484084721100015")
    result = api.call(
        "POST",
        "/entities/resolve",
        200,
        json={
            "name": "Bir A.Ş.",
            "schema_type": "Company",
            "tax_number": "484 084 7211",
            "mersis_number": "0484084721100015",
        },
    )
    assert result["outcome"] == "ambiguous"
    assert {c["entity_id"] for c in result["candidates"]} == {a, b}


# ── Tarama ───────────────────────────────────────────────────────────────────


def test_yanitta_eksik_ozne_kosuyu_temiz_gostermez(api_client: TestClient) -> None:
    api = Api(api_client, "kismi1")
    person, target = api.entity("Ayşe Kaya", "Person"), api.entity("Deniz A.Ş.")
    api.link(person, target)
    _install(api_client, {}, skip="Ayşe")
    run = api.call("POST", f"/screenings/from-entity/{target}", 502)
    assert run["status"] == "failed"
    assert {s["name"]: s["outcome"] for s in run["subjects"]} == {
        "Deniz A.Ş.": "ok",
        "Ayşe Kaya": "failed",
    }
    risk = api.call("GET", f"/reports/risk/{target}", 200)
    assert risk["level"] != "standard"


def test_karar_ozneyle_tasinir_yeni_yoneticiye_yapismaz(api_client: TestClient) -> None:
    api = Api(api_client, "tasima1")
    target = api.entity("Deniz A.Ş.")
    old, new = api.entity("Eski Müdür", "Person"), api.entity("Yeni Müdür", "Person")
    first_link = api.link(old, target)["id"]
    _install(api_client, {"Müdür": _hit("NK-9", "Müdür")})
    run = api.call("POST", f"/screenings/from-entity/{target}", 201)
    (candidate,) = run["candidates"]
    api.call(
        "POST",
        f"/screenings/{run['id']}/candidates/{candidate['id']}/decision",
        200,
        json={"decision": "dismissed", "note": "Doğum tarihi farklı."},
    )
    again = api.call("POST", f"/screenings/from-entity/{target}", 201)
    assert again["candidates"][0]["decision"] == "dismissed"
    assert again["candidates"][0]["carried_from_id"] is not None

    api.call("DELETE", f"/entities/{target}/relationships/{first_link}", 204)
    api.link(new, target)
    swapped = api.call("POST", f"/screenings/from-entity/{target}", 201)
    assert swapped["candidates"][0]["decision"] == "pending"
    assert swapped["candidates"][0]["carried_from_id"] is None


def test_onayli_eslesme_cok_sayida_kosudan_sonra_da_dosyada(api_client: TestClient) -> None:
    api = Api(api_client, "tasima2")
    target = api.entity("Karanlık A.Ş.")
    _install(api_client, {"Karanlık": _hit("NK-1", "Karanlık")})
    run = api.call("POST", f"/screenings/from-entity/{target}", 201)
    api.call(
        "POST",
        f"/screenings/{run['id']}/candidates/{run['candidates'][0]['id']}/decision",
        200,
        json={"decision": "confirmed", "note": "Doğrulandı."},
    )
    _install(api_client, {})
    for _ in range(11):
        api.call("POST", f"/screenings/from-entity/{target}", 201)
    assert any("sanction" in code for code in api.risk_codes(target))


def test_baska_adin_taramasi_varliga_yazilamaz(api_client: TestClient) -> None:
    api = Api(api_client, "uyum1")
    target = api.entity("Karanlık A.Ş.")
    _install(api_client, {})
    response = api_client.post(
        "/api/v1/screenings",
        json={"subject": {"name": "Masum Ltd"}, "entity_id": target},
        headers=api.headers,
    )
    assert response.status_code in (400, 422)


def test_kalabalik_dosya_kuyruga_alinir_kuyruk_yoksa_503(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = Api(api_client, "kuyruk1")
    target = api.entity("Deniz A.Ş.")
    for i in range(6):
        api.link(api.entity(f"Müdür {'ABCDEF'[i]}", "Person"), target)
    sent: list[dict[str, Any]] = []
    monkeypatch.setattr("aegis_api.queue.dispatch", lambda _n, **kw: sent.append(kw) or "id")
    run = api.call("POST", f"/screenings/from-entity/{target}", 202)
    assert run["status"] == "queued"
    assert len(sent) == 1

    def down(*_a: Any, **_k: Any) -> str:
        raise ConnectionError("broker yok")

    monkeypatch.setattr("aegis_api.queue.dispatch", down)
    error = api.call("POST", f"/screenings/from-entity/{target}", 503)
    assert error["error"]["code"] == "service_unavailable"
    assert "broker" not in json.dumps(error)
    latest = api.call("GET", "/screenings", 200)["items"][0]
    assert (latest["status"], latest["id"] != run["id"]) == ("failed", True)


def test_ilk_izleme_kosusu_yaptirimda_alarm_uretir(api_client: TestClient) -> None:
    api = Api(api_client, "izle1")
    target = api.entity("Karanlık A.Ş.")
    api.call("PUT", f"/entities/{target}/monitoring", 200, json={"monitored": True})
    _install(api_client, {"Karanlık": _hit("NK-1", "Karanlık")})
    assert api.call("POST", "/monitoring/run", 200)["alerts"] == 1
    assert api.call("POST", "/monitoring/run", 200)["alerts"] == 0


# ── Toplu iş ─────────────────────────────────────────────────────────────────


def _batch(api: Api, csv: str, mapping: dict[str, str]) -> str:
    created = api.call(
        "POST",
        "/batches",
        201,
        files={"file": ("liste.csv", csv.encode(), "text/csv")},
        data={"mapping": json.dumps(mapping)},
    )
    return str(created["id"])


def test_vergi_no_tutar_ad_tutmazsa_satir_insana_kalir(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = Api(api_client, "toplu7")
    existing = api.entity("Deniz Ticaret A.Ş.", tax_number=VKN_A)
    bid = _batch(
        api,
        f"Unvan;Vergi No\nKaranlık Lojistik;{VKN_A}\n",
        {"name": "Unvan", "tax_number": "Vergi No"},
    )
    sent: list[str] = []
    monkeypatch.setattr("aegis_api.queue.dispatch", lambda name, **_k: sent.append(name) or "id")
    _install(api_client, {})
    api.call("POST", f"/batches/{bid}/start", 200)
    result = api.call("POST", f"/batches/{bid}/process", 200)
    assert (result["needs_review"], result["done"]) == (1, 0)
    (row,) = api.call("GET", f"/batches/{bid}/rows", 200)["items"]
    # Karar verilince satır yeniden kuyruğa girer (kendiliğinden işlenir).
    sent.clear()
    api.call("POST", f"/batches/{bid}/rows/{row['id']}/resolve", 200, json={"entity_id": existing})
    assert len(sent) == 1


def test_yarida_kalan_tarama_satiri_basarili_saymaz_ve_hep_denenebilir(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = Api(api_client, "toplu8")
    monkeypatch.setattr("aegis_api.queue.dispatch", lambda *_a, **_k: "id")
    bid = _batch(api, "Unvan\nDeniz Ticaret\n", {"name": "Unvan"})
    _install(api_client, {}, skip="Deniz")
    api.call("POST", f"/batches/{bid}/start", 200)
    for _ in range(4):
        assert api.call("POST", f"/batches/{bid}/process", 200)["failed"] == 1
        api.call("POST", f"/batches/{bid}/retry", 200)


# ── Hata gövdesi ve denetim izi ──────────────────────────────────────────────


def test_422_girdiyi_geri_yazmaz(api_client: TestClient) -> None:
    api = Api(api_client, "hata1")
    response = api_client.post(
        "/api/v1/entities", json={"national_id": TCKN, "name": 5}, headers=api.headers
    )
    assert response.status_code == 422
    assert TCKN not in response.text


def test_denetim_izi_truncate_edilemez(api_client: TestClient, admin_database_url: str) -> None:
    Api(api_client, "iz1")
    engine = create_engine(admin_database_url)
    with engine.connect() as conn:
        before = conn.scalar(text("SELECT count(*) FROM audit_event"))
        with pytest.raises(DBAPIError):
            conn.execute(text("TRUNCATE audit_event"))
        conn.rollback()
        assert conn.scalar(text("SELECT count(*) FROM audit_event")) == before
    engine.dispose()


def test_olmayan_kimlik_404(api_client: TestClient) -> None:
    api = Api(api_client, "yok1")
    api.call("GET", f"/entities/{uuid.uuid4()}", 404)


# ── Panel sayaçları ──────────────────────────────────────────────────────────


def test_panel_sayaclari_guncel_kosulardan_gelir(api_client: TestClient) -> None:
    """Sayaçlar son sayfadan değil bütün güncel koşulardan; eskisini yalnız tam kapsayan siler."""
    api = Api(api_client, "panelsay")
    company = api.entity("Karanlık Panel A.Ş.")
    person = api.entity("Deniz Karanlık", "Person")
    api.link(person, company)

    def overview() -> tuple[int, int, int]:
        data = api.call("GET", "/screenings/overview", 200)
        return data["failed"], data["pending"], data["queue_total"]

    assert overview() == (0, 0, 0)
    # Motor yanıtında kişi yok: kısmi koşu başarısız sayılır, bulunan aday kuyrukta kalır.
    _install(api_client, {"Panel": _hit("PN-1", "Karanlık Panel")}, skip="Deniz")
    first = api.call("POST", f"/screenings/from-entity/{company}", 502)
    assert overview() == (1, 1, 1)

    # Yalnız şirketi kapsayan yeni koşu, kişiyi taramayan eski koşuyu geçersiz kılmaz.
    _install(api_client, {"Panel": _hit("PN-1", "Karanlık Panel")})
    subject = {"name": "Karanlık Panel A.Ş.", "subject_type": "company"}
    api.call("POST", "/screenings", 201, json={"subject": subject, "entity_id": company})
    assert overview() == (1, 2, 2)

    # Hepsini kapsayan tamamlanmış koşu ikisinin de yerini alır.
    full = api.call("POST", f"/screenings/from-entity/{company}", 201)
    assert overview() == (0, 1, 1)
    queue = api.call("GET", "/screenings?needs_action=true", 200)
    assert queue["total"] == 1
    assert [item["id"] for item in queue["items"]] == [full["id"]]
    assert first["id"] != full["id"]
    assert api.call("GET", "/screenings", 200)["total"] == 3

    # Kayda bağlı olmayan aramada farklı kimlik numarası başka kişidir, birbirini silmez.
    for number in ("1111111111", "2222222222"):
        body = {
            "subject": {
                "name": "Panel Ticaret",
                "subject_type": "company",
                "identifiers": {"taxNumber": number},
            }
        }
        api.call("POST", "/screenings", 201, json=body)
    assert overview() == (0, 3, 3)

    # Tek kaydın kuyruğu: uzun kuyrukta sayfa sınırının dışında kalan kayıt da bulunur.
    own = api.call("GET", f"/screenings?needs_action=true&entity_id={company}&limit=1", 200)
    assert (own["total"], [item["id"] for item in own["items"]]) == (1, [full["id"]])
    idle = api.call("GET", f"/screenings?needs_action=true&entity_id={person}", 200)
    assert (idle["total"], idle["items"]) == (0, [])
    assert api.call("GET", f"/screenings?entity_id={company}", 200)["total"] == 3


# ── Liste sınırları ──────────────────────────────────────────────────────────


def test_listeler_sinirda_sessizce_kesilmez(api_client: TestClient) -> None:
    """Sınırı aşan liste toplamını söyler ve kalanına ``offset`` ile ulaşılır."""
    api = Api(api_client, "listesinir")
    company = api.entity("Liste Sınırı A.Ş.")
    for number in range(3):
        body = {"entity_id": company, "title": f"Konu {number}", "severity": "info"}
        api.call("POST", "/cases", 201, json=body)
        api.call("POST", f"/entities/{company}/sib-drafts", 201)
        file = (f"liste-{number}.csv", f"unvan\nListe Satırı {number} Ltd.\n".encode(), "text/csv")
        api.call(
            "POST", "/batches", 201, files={"file": file}, data={"mapping": '{"name": "unvan"}'}
        )

    for path in ("/cases", "/sib-drafts", "/batches"):
        pages = [api.call("GET", f"{path}?limit=2&offset={offset}", 200) for offset in (0, 2)]
        assert [page["total"] for page in pages] == [3, 3], path
        seen = [item["id"] for page in pages for item in page["items"]]
        assert len(seen) == len(set(seen)) == 3, path
    assert api.call("GET", "/cases?overdue=true", 200)["total"] == 0
    assert api.call("GET", "/monitoring/alerts", 200)["total"] == 0
