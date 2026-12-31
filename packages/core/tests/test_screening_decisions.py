"""Önceki kararın tanınması (ADR-0020) ve risk özetinin gece koşularından etkilenmemesi."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from aegis_core.models import MatchCandidate, Screening
from aegis_core.reports.dossier import coverage_view, effective_screenings
from aegis_core.reports.risk import (
    CODE_SANCTION_CONFIRMED,
    CODE_SCREENING_AGED,
    CODE_SCREENING_FAILED,
    CODE_SCREENING_MISSING,
    CODE_SCREENING_STALE_LIST,
    CODE_SCREENING_UNCOVERED,
    CoverageView,
    RiskLevel,
    ScreeningView,
    assess_risk,
)
from aegis_core.screening.decisions import DecisionBook, identity_of

NOW = datetime(2026, 12, 31, tzinfo=UTC)


def _run(day: int, *subjects: dict[str, Any], status: str = "completed", **kw: Any) -> Screening:
    snaps = [{"key": f"s{i}", "type": "person", **s} for i, s in enumerate(subjects)]
    at = NOW - timedelta(days=day)
    return Screening(
        id=uuid.uuid4(), subjects=snaps, status=status, created_at=at, completed_at=at,
        dataset="default", dataset_versions=kw.get("versions", {}),
    )  # fmt: skip


def _cand(
    run: Screening, key: str, ext: str, decision: str = "pending", topics: Any = (), day: int = 0
) -> MatchCandidate:
    name = next(s["name"] for s in run.subjects if s["key"] == key)
    return MatchCandidate(
        id=uuid.uuid4(), screening_id=run.id, subject_key=key, subject_name=name, external_id=ext,
        caption=ext, score=0.9, decision=decision, topics=list(topics), datasets=[], band="review",
        flagged=False, decided_automatically=False, reviewed_at=NOW - timedelta(days=day),
    )  # fmt: skip


def test_karar_konuma_degil_kisiye_baglidir() -> None:
    old = _run(5, {"name": "Ayşe Örnek"}, {"name": "Can Deneme"})
    book = DecisionBook.build([(_cand(old, "s1", "X", "dismissed"), old.subjects)])
    assert book.find(identity_of("CAN DENEME"), "X") is not None
    assert book.find(identity_of("Yeni Kişi"), "X") is None  # eskiden s1'e yapışırdı


def test_ayni_adli_iki_kisi_ve_farkli_tuzel_bicim_ayrilir() -> None:
    a, b = uuid.uuid4(), uuid.uuid4()
    old = _run(5, {"name": "Can Deneme", "entity_id": str(a)})
    book = DecisionBook.build([(_cand(old, "s0", "X", "dismissed"), old.subjects)])
    assert book.find(identity_of("Can Deneme", a), "X") is not None
    assert book.find(identity_of("Can Deneme", b), "X") is None
    assert identity_of("ABC Ltd. Şti.") != identity_of("ABC A.Ş.")


def test_eleme_yeni_konu_gelince_gecersizdir_onay_kalir() -> None:
    old = _run(5, {"name": "A B"})
    book = DecisionBook.build(
        [
            (_cand(old, "s0", "E", "dismissed", ["role.pep"]), old.subjects),
            (_cand(old, "s0", "O", "confirmed", ["role.pep"]), old.subjects),
        ]
    )
    e, o = book.find(identity_of("A B"), "E"), book.find(identity_of("A B"), "O")
    assert e is not None
    assert o is not None
    assert e.applies_to(["role.pep"])
    assert not e.applies_to(["role.pep", "sanction"])
    assert o.applies_to(["role.pep", "sanction"])


def test_onayli_yaptirim_gece_kosulariyla_dosyadan_dusmez() -> None:
    old = _run(40, {"name": "A B"})
    confirmed = _cand(old, "s0", "X", "confirmed", ["sanction"], day=40)
    nightly = [_run(d, {"name": "A B"}) for d in range(10)]
    pairs = [(r, [_cand(r, "s0", "X", "pending", ["sanction"])]) for r in nightly]
    book = DecisionBook.build([(confirmed, old.subjects)])
    result = assess_risk(screenings=effective_screenings([*pairs, (old, [confirmed])], book))
    assert result.level is RiskLevel.HIGH
    assert [f.code for f in result.findings] == [CODE_SANCTION_CONFIRMED]  # bir kez sayılır
    assert result.complete


def test_onayli_pep_kaydina_sonradan_eklenen_yaptirim_gorunur() -> None:
    old, new = _run(5, {"name": "A B"}), _run(0, {"name": "A B"})
    confirmed = _cand(old, "s0", "X", "confirmed", ["role.pep"])
    book = DecisionBook.build([(confirmed, old.subjects)])
    views = effective_screenings(
        [(new, [_cand(new, "s0", "X", topics=["role.pep", "sanction"])]), (old, [confirmed])], book
    )
    assert assess_risk(screenings=views).level is RiskLevel.HIGH


def test_sonraki_eleme_onayi_kaldirir() -> None:
    first, second = _run(5, {"name": "A B"}), _run(1, {"name": "A B"})
    book = DecisionBook.build(
        [
            (_cand(first, "s0", "X", "confirmed", ["sanction"], day=5), first.subjects),
            (_cand(second, "s0", "X", "dismissed", ["sanction"], day=1), second.subjects),
        ]
    )
    assert book.confirmed() == []


def test_yeniden_taranip_gelmeyen_bekleyen_aday_dosyayi_acik_tutmaz() -> None:
    old, new = _run(5, {"name": "A B"}), _run(0, {"name": "A B"})
    views = effective_screenings([(new, []), (old, [_cand(old, "s0", "X")])], DecisionBook())
    assert assess_risk(screenings=views).complete


def test_kismi_kosunun_adayi_ve_eksigi_birlikte_gorunur() -> None:
    run = _run(
        0,
        {"name": "A B", "outcome": "ok"},
        {"name": "C D", "outcome": "failed"},
        status="failed",
    )
    views = effective_screenings([(run, [_cand(run, "s0", "X")])], DecisionBook())
    result = assess_risk(screenings=views)
    assert {f.code for f in result.findings} == {"match.pending", CODE_SCREENING_FAILED}
    assert result.level is RiskLevel.UNKNOWN


def test_gecmiste_kalan_hata_dosyayi_acik_tutmaz() -> None:
    failed = _run(3, {"name": "A B", "outcome": "failed"}, status="failed")
    ok = _run(0, {"name": "A B", "outcome": "ok"})
    views = effective_screenings([(ok, []), (failed, [])], DecisionBook())
    assert assess_risk(screenings=views).complete
    views = effective_screenings([(failed, []), (ok, [])], DecisionBook())
    assert not assess_risk(screenings=views).complete


def test_yalniz_siradaki_kosu_tamamlanmis_sayilmaz() -> None:
    result = assess_risk(screenings=[ScreeningView("queued", None, "default")])
    assert result.level is RiskLevel.UNKNOWN
    assert not result.complete
    assert [f.code for f in result.findings] == [CODE_SCREENING_MISSING]


def test_kapsam_yeni_yonetici_eski_liste_ve_eski_tarama() -> None:
    exported = (NOW - timedelta(days=90)).isoformat()
    run = _run(60, {"name": "A B"}, versions={"masak": {"last_export_at": exported}})
    subjects = [(identity_of("A B"), "A B"), (identity_of("Yeni Yönetici"), "Yeni Yönetici")]
    cov = coverage_view([(run, [])], subjects, staleness_hours=24)
    assert cov.uncovered == ("Yeni Yönetici",)
    assert cov.stale_lists == ("masak",)
    result = assess_risk(
        screenings=effective_screenings([(run, [])], DecisionBook()), coverage=cov, assessed_at=NOW
    )
    assert {f.code for f in result.findings} == {
        CODE_SCREENING_UNCOVERED, CODE_SCREENING_STALE_LIST, CODE_SCREENING_AGED,
    }  # fmt: skip
    assert result.level is RiskLevel.STANDARD  # kapsam notu seviyeyi yükseltmez
    assert not result.complete


def test_ozet_cumlesi_turkce_buyuk_harfi_bozmaz() -> None:
    from aegis_core.reports.risk import _turkish_decapitalize

    assert _turkish_decapitalize("Onaylanmış PEP eşleşmesi") == "onaylanmış PEP eşleşmesi"
    assert _turkish_decapitalize("İzleme") == "izleme"
    assert CoverageView().uncovered == ()
