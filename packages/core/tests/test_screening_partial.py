"""Kısmi ve kesilmiş tarama yanıtı: eksik özne hiçbir yerde "temiz" görünmemeli."""

from __future__ import annotations

import asyncio
from typing import Any

import httpx
import pytest

from aegis_core.retention import retention_deadline
from aegis_core.screening.service import WIDE_CANDIDATE_LIMIT, MatchOutcome, match_subjects
from aegis_core.screening.thresholds import ScreeningThresholds
from aegis_core.screening.topics import has_pep_topic, has_sanction_topic
from aegis_core.screening.yente import MatchQuery, YenteClient, parse_match_response

T = ScreeningThresholds()


def _q(n: int) -> list[MatchQuery]:
    return [MatchQuery(key=f"s{i}", schema="Person", names=(f"ad {i}",)) for i in range(n)]


def _run(handler: Any, queries: list[MatchQuery], limit: int = 10) -> MatchOutcome:
    async def go() -> MatchOutcome:
        http = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://y")
        return await match_subjects(
            YenteClient("http://y", client=http), queries, thresholds=T, limit=limit
        )

    return asyncio.run(go())


@pytest.mark.parametrize(
    "response",
    [
        {"status": 500, "error": "boom"},
        "metin",
        {"status": 200},
        {"status": 200, "results": [{"caption": "kimliksiz"}]},
        {"status": 200, "results": [{"id": "skorsuz"}]},
    ],
)
def test_okunamayan_yanit_eksik_olarak_isaretlenir(response: Any) -> None:
    parsed = parse_match_response(
        {"responses": {"s0": response, "s1": {"status": 200, "results": []}}}
    )
    assert "s0" in parsed.errors
    assert "s1" not in parsed.errors  # gerçekten boş sonuç eksik sayılmaz


def test_yanitta_hic_olmayan_ozne_eksiktir() -> None:
    out = _run(
        lambda _r: httpx.Response(200, json={"responses": {"s0": {"status": 200, "results": []}}}),
        _q(2),
    )
    assert set(out.errors) == {"s1"}


def _crowd(total: int, score: float) -> Any:
    calls: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        limit = int(request.url.params["limit"])
        calls.append(limit)
        results = [{"id": f"N{i}", "score": score} for i in range(min(total, limit))]
        return httpx.Response(200, json={"responses": {"s0": {"status": 200, "results": results}}})

    handler.calls = calls  # type: ignore[attr-defined]
    return handler


def test_karar_bandinda_kesilen_liste_genis_sorulur() -> None:
    handler = _crowd(30, 0.8)
    out = _run(handler, _q(1))
    assert len(out.results["s0"]) == 30
    assert out.truncated == frozenset()
    assert len(handler.calls) == 2


def test_genis_sinira_da_sigmayan_liste_kesildi_der() -> None:
    out = _run(_crowd(500, 0.8), _q(1))
    assert len(out.results["s0"]) == WIDE_CANDIDATE_LIMIT
    assert out.truncated == {"s0"}


def test_otomatik_eleme_bandindaki_kesinti_onemsizdir() -> None:
    handler = _crowd(30, 0.55)
    out = _run(handler, _q(1))
    assert len(out.results["s0"]) == 10
    assert out.truncated == frozenset()
    assert len(handler.calls) == 1


def test_kalabalik_dosya_parcalanir() -> None:
    sizes: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        import json

        keys = list(json.loads(request.content)["queries"])
        sizes.append(len(keys))
        return httpx.Response(
            200, json={"responses": {k: {"status": 200, "results": []} for k in keys}}
        )

    out = _run(handler, _q(120))
    assert sizes == [50, 50, 20]
    assert len(out.results) == 120
    assert out.errors == {}


def test_konu_tanimi_tek_kaynaktan() -> None:
    match = parse_match_response(
        {
            "responses": {
                "s0": {"results": [{"id": "x", "score": 1, "properties": {"topics": ["poi"]}}]}
            }
        }
    )["s0"][0]
    assert match.is_pep is has_pep_topic(["poi"]) is False
    assert has_sanction_topic(["asset.frozen"])


def test_saklama_suresi_takvim_yilidir() -> None:
    from datetime import UTC, datetime

    assert retention_deadline(5, start=datetime(2026, 12, 31, tzinfo=UTC)) == datetime(
        2031, 12, 31, tzinfo=UTC
    )
    assert retention_deadline(5, start=datetime(2028, 2, 29, tzinfo=UTC)) == datetime(
        2033, 3, 1, tzinfo=UTC
    )
