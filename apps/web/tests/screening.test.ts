import assert from "node:assert/strict";
import { test } from "node:test";

import { freshnessIssues, isPartial, riskHeadline, topicLabel } from "../src/lib/screening.ts";
import type { DatasetFreshness, DatasetState, ScreeningStatus, ScreeningSummary, SubjectSnapshot } from "../src/lib/screening.ts";

type Outcome = SubjectSnapshot["outcome"];

function run(status: ScreeningStatus, outcomes: Outcome[], summary: Partial<ScreeningSummary> = {}) {
  return {
    status,
    subjects: outcomes.map((outcome, i): SubjectSnapshot => ({
      key: `s${i}`, name: "Örnek", normalized: "ornek", ascii: "ornek", stripped: [], type: "Company", role: "self",
      country: null, identifiers: {}, outcome,
    })),
    summary: { total: 0, pending: 0, confirmed: 0, dismissed: 0, flagged: 0, flagged_pending: 0, sanction_hits: 0, pep_hits: 0, ...summary },
  };
}

function dataset(name: string, patch: Partial<DatasetState> = {}): DatasetState {
  return { name, title: null, version: "1", last_export_at: null, entity_count: 1, checked_at: "2026-12-31T00:00:00Z", age_hours: 2, stale: false, ...patch };
}

function freshness(datasets: DatasetState[]): DatasetFreshness {
  return { staleness_threshold_hours: 48, any_stale: datasets.some((d) => d.stale), datasets };
}

test("sonuçsuz ya da eksik koşu asla temiz (yeşil) görünmez", () => {
  const cases = [
    run("failed", ["failed"]),
    run("failed", ["ok", "failed"]),
    run("failed", [undefined]),
    run("queued", [undefined]),
    run("running", [undefined]),
    run("completed", ["ok", "truncated"]),
    run("completed", ["truncated"], { total: 3, dismissed: 3 }),
  ];
  for (const c of cases) assert.notEqual(riskHeadline(c).tone, "success", JSON.stringify(c.subjects.map((s) => s.outcome)));
});

test("yarım koşu ile hiç yapılamayan koşu ayrı yazılır", () => {
  assert.equal(isPartial(run("failed", ["ok", "failed"])), true);
  assert.equal(isPartial(run("failed", ["failed", "failed"])), false);
  assert.match(riskHeadline(run("failed", ["ok", "failed"])).text, /yarım kaldı.*temiz değil/);
  assert.match(riskHeadline(run("failed", ["failed"])).text, /sonuç YOK/);
});

test("onaylı eşleşme varken bekleyenler de söylenir", () => {
  const head = riskHeadline(run("completed", ["ok"], { total: 3, confirmed: 1, pending: 2 }));
  assert.equal(head.tone, "danger");
  assert.match(head.text, /2 eşleşme daha/);
});

test("tam ve eşleşmesiz koşu temizdir", () => {
  assert.equal(riskHeadline(run("completed", ["ok", "ok"])).tone, "success");
});

test("liste durumu bilinmiyorsa, eskiyse ya da MASAK listesi yoksa söylenir", () => {
  assert.equal(freshnessIssues(null).length, 1);
  assert.equal(freshnessIssues(freshness([])).length, 1);
  assert.deepEqual(freshnessIssues(freshness([dataset("sanctions"), dataset("masak_dondurma")])), []);
  assert.match(freshnessIssues(freshness([dataset("sanctions")])).join(" "), /MASAK/);
  const never = [dataset("sanctions"), dataset("masak_dondurma", { stale: true, age_hours: null, entity_count: null })];
  assert.match(freshnessIssues(freshness(never)).join(" "), /MASAK.*yüklü değil; taramalar bu listeyi kapsamıyor/);
  assert.equal(freshnessIssues(freshness(never)).length, 1);
  const old = freshnessIssues(freshness([dataset("masak_dondurma", { stale: true, age_hours: 80.7 })]));
  assert.match(old.join(" "), /48 saatten eski.*80 saat/);
  assert.match(freshnessIssues(freshness([dataset("masak_dondurma", { stale: true, age_hours: null })])).join(" "), /bilinmiyor/);
});

test("PEP yakını ve ilgili kişi PEP diye etiketlenmez", () => {
  assert.match(topicLabel("role.pep"), /PEP/);
  assert.doesNotMatch(topicLabel("role.rca"), /^Siyasi/);
  assert.doesNotMatch(topicLabel("poi"), /PEP/);
  assert.equal(topicLabel("asset.frozen"), "Malvarlığı dondurma");
});
