import assert from "node:assert/strict";
import { test } from "node:test";

import { dateInputValue, formatDateOnly, formatDateTime, formatDay, formatTimestamp } from "../src/lib/tarih.ts";

// 31 Aralık 22:30 UTC, Türkiye'de 1 Ocak 01:30'dur.
const LATE = "2026-12-31T22:30:15Z";

test("saatler makinenin diliminden bağımsız Türkiye saatidir", () => {
  assert.match(formatDateTime(LATE), /^0?1\.01\.2027.*01:30/);
  assert.match(formatTimestamp(LATE), /^0?1\.01\.2027.*01:30:15/);
  assert.equal(formatDay(LATE), "01.01.2027");
  assert.equal(dateInputValue(LATE), "2027-01-01");
});

test("saatsiz tarih kaymaz, boş değer uydurulmaz", () => {
  assert.equal(formatDateOnly("1980-01-01"), "01.01.1980");
  assert.equal(formatDateOnly("1980"), "1980");
  assert.equal(formatDateOnly(null), null);
  assert.equal(formatDateTime(null), "—");
  assert.equal(dateInputValue(undefined), "");
});
