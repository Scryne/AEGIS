import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { memberLabel } from "../src/lib/cases.ts";
import { ACTION_LABELS } from "../src/lib/reports.ts";

test("sunucunun yazdığı her denetim eyleminin Türkçe adı var", () => {
  const source = readFileSync(new URL("../../../packages/core/src/aegis_core/models/audit_event.py", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("class AuditAction"));
  const actions = [...body.matchAll(/^ {4}[A-Z_]+ = "([a-z_.]+)"/gm)].map((match) => match[1]);
  assert.ok(actions.length > 40, `yalnız ${actions.length} eylem bulundu`);
  assert.deepEqual(actions.filter((action) => !(action in ACTION_LABELS)), []);
});

test("ekip listesi yüklenemezse kişi yok denmez", () => {
  const members = [{ user_id: "1", email: "a@example.com", full_name: null, role: "analyst" }];
  assert.equal(memberLabel(members, "1"), "a@example.com");
  assert.equal(memberLabel(members, null), "Atanmadı");
  assert.equal(memberLabel(null, "1"), "Ad yüklenemedi");
  assert.equal(memberLabel(members, "2"), "Ekipten çıkarılmış üye");
});
