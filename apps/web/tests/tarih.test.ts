import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { dateInputValue, formatDateOnly, formatDateTime, formatDay, formatTimestamp } from "../src/lib/tarih.ts";
import { COUNTRY_OPTIONS, countryName } from "../src/lib/ulkeler.ts";

// 31 Aralık 22:30 UTC, Türkiye'de 1 Ocak 01:30'dur.
const LATE = "2026-12-31T22:30:15Z";

test("saatler makinenin diliminden bağımsız Türkiye saatidir", () => {
  assert.equal(formatDateTime(LATE), "01.01.2027 01:30");
  assert.equal(formatTimestamp(LATE), "01.01.2027 01:30:15");
  assert.equal(formatDay(LATE), "01.01.2027");
  assert.equal(dateInputValue(LATE), "2027-01-01");
});

test("saatsiz tarih kaymaz, boş değer uydurulmaz", () => {
  assert.equal(formatDateOnly("1980-01-01"), "01.01.1980");
  assert.equal(formatDateOnly("1980"), "1980");
  assert.equal(formatDateOnly(null), null);
  assert.equal(formatDateTime(null), "—");
  assert.equal(formatDateTime("bozuk"), "—");
  assert.equal(dateInputValue(undefined), "");
});

test("ülke adı ICU sürümüne bağlı değildir", () => {
  assert.equal(countryName("hk"), "Hong Kong (HK)");
  assert.equal(countryName("TR"), "Türkiye (TR)");
  assert.equal(countryName("zz"), "ZZ");
  assert.equal(COUNTRY_OPTIONS.length, 207);
  const source = readFileSync(new URL("../src/lib/ulkeler.ts", import.meta.url), "utf8");
  assert.ok(!source.includes("new Intl."));
});
