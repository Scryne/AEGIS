import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

import { ACCESS_FALLBACK_SECONDS, accessMaxAge, apiTarget, needsRefresh, safeNext, tokenExpiry } from "../src/lib/oturum.ts";

const NOW = 1_800_000_000_000;

function jwt(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `x.${body}.y`;
}

test("jeton süresi base64url gövdeden okunur, bozuksa null", () => {
  assert.equal(tokenExpiry(jwt({ exp: 1_800_000_600, ad: "Şükrü ÿÿ??>>" })), 1_800_000_600);
  for (const bad of ["", "a", "a.b.c", jwt({}), jwt({ exp: "1" })]) assert.equal(tokenExpiry(bad), null);
});

test("cookie ömrü jetonun gerçek süresidir", () => {
  assert.equal(accessMaxAge(jwt({ exp: NOW / 1000 + 600 }), NOW), 600);
  assert.equal(accessMaxAge(jwt({ exp: NOW / 1000 - 5 }), NOW), 0);
  assert.equal(accessMaxAge("bozuk", NOW), ACCESS_FALLBACK_SECONDS);
});

test("jeton bitmeden az önce tazelenir", () => {
  assert.equal(needsRefresh(undefined, NOW), true);
  assert.equal(needsRefresh("", NOW), true);
  assert.equal(needsRefresh(jwt({ exp: NOW / 1000 + 20 }), NOW), true);
  assert.equal(needsRefresh(jwt({ exp: NOW / 1000 + 300 }), NOW), false);
});

test("girişten sonra yalnız site içi adrese dönülür", () => {
  assert.equal(safeNext("/entities/42?sekme=ubo"), "/entities/42?sekme=ubo");
  const rejected = [null, undefined, "", "//kotu.example", "/\\kotu.example", "/\t/kotu.example", "https://kotu.example",
    "javascript:alert(1)", "/login", "/login?next=/x", "/", "/api/session"];
  for (const next of rejected) assert.equal(safeNext(next), "/dashboard", String(next));
});

test("proxy hedefi /api/v1 dışına çıkamaz", () => {
  assert.equal(apiTarget("http://api", ["entities", "a b"], "?q=1")?.href, "http://api/api/v1/entities/a%20b?q=1");
  assert.equal(apiTarget("http://api", ["a/../../healthz"], "")?.pathname, "/api/v1/a%2F..%2F..%2Fhealthz");
  for (const segments of [[], [".."], ["entities", "..", "..", "x"], ["."], ["a", ""]]) {
    assert.equal(apiTarget("http://api", segments, ""), null);
  }
});

test("proxy.ts oturum isteyen her bölümü kapsar", () => {
  const source = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
  const sections = readdirSync(new URL("../src/app/(app)/", import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  assert.ok(sections.length > 5);
  for (const name of sections) assert.ok(source.includes(`"/${name}/:path*"`), `${name} matcher'da yok`);
});
