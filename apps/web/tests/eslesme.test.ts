import assert from "node:assert/strict";
import { test } from "node:test";

import type { Entity } from "../src/lib/entities.ts";
import {
  alignNames,
  compareFields,
  countStates,
  effectText,
  findingSentence,
  foldWords,
  ourValue,
  subjectEntityId,
} from "../src/lib/eslesme.ts";
import { elapsed, initials } from "../src/lib/metin.ts";
import type { MatchCandidate, SubjectSnapshot } from "../src/lib/screening.ts";

const entity = (patch: Partial<Entity>) =>
  ({ country: "tr", address: null, tax_number: null, national_id_masked: null, incorporation_date: null, birth_date: null, ...patch }) as Entity;
const candidate = (properties: Record<string, string[]>, features: Record<string, number> = {}) =>
  ({ properties, features, countries: [] }) as unknown as MatchCandidate;
const person = { type: "person", country: null, identifiers: {} } as unknown as SubjectSnapshot;
const stateOf = (fields: ReturnType<typeof compareFields>, key: string) => fields.find((f) => f.key === key)?.state;

test("Türkçe harf ve noktalama karşılaştırmada fark yaratmaz", () => {
  assert.deepEqual(foldWords("IŞIK İnşaat-Çelik A.Ş."), ["isik", "insaat", "celik", "a", "s"]);
});

test("adlar sözcük sözcük hizalanır, fazla sözcük eksik sayılır", () => {
  const words = alignNames("Yıldız İnşaat Sanayi", "Yildiz Insaat");
  assert.deepEqual(words.map((w) => w.state), ["same", "same", "missing"]);
  assert.equal(words[2].theirs, null);
});

test("listede olmayan bilgi farklı değil bilinmiyor sayılır", () => {
  const fields = compareFields(undefined, entity({ tax_number: "0000012788", incorporation_date: "2014-04-12", address: "Muğla" }), candidate({}));
  assert.deepEqual(fields.map((f) => f.state), ["unknown", "unknown", "unknown", "unknown"]);
});

test("yüklenemeyen kütük kaydı kayıtta yok diye yazılmaz", () => {
  const [, date] = compareFields(undefined, null, candidate({}), true);
  assert.equal(ourValue(date), "Yüklenemedi");
  assert.match(findingSentence(date), /kayıtta okunamadı/);
  assert.equal(ourValue(compareFields(undefined, entity({}), candidate({}))[1]), "Kayıtta yok");
});

test("aday kendi kütük kaydıyla karşılaştırılır, ilgili kişi ana kayda bağlanmaz", () => {
  const as = (patch: object) => patch as SubjectSnapshot;
  assert.equal(subjectEntityId(as({ role: "director", entity_id: "kisi" }), "sirket"), "kisi");
  assert.equal(subjectEntityId(as({ role: "director" }), "sirket"), null);
  assert.equal(subjectEntityId(as({ role: "self" }), "sirket"), "sirket");
});

test("yalnız yılı bilinen tarih benzer, başka yıl farklıdır", () => {
  const own = entity({ incorporation_date: "2014-04-12" });
  assert.equal(stateOf(compareFields(undefined, own, candidate({ incorporationDate: ["2014"] })), "date"), "similar");
  assert.equal(stateOf(compareFields(undefined, own, candidate({ incorporationDate: ["2009"] })), "date"), "different");
});

test("maskeli kimlik numarası listedekiyle aynı ya da farklı diye yorumlanmaz", () => {
  const fields = compareFields(person, entity({ national_id_masked: "*******0776" }), candidate({ idNumber: ["10000000776"] }));
  assert.equal(stateOf(fields, "identifier"), "unknown");
});

test("numara ve ülke çelişkisi farklı görünür ve gerekçe cümlesi iki tarafı da yazar", () => {
  const fields = compareFields(undefined, entity({ tax_number: "0000012788" }), candidate({ taxNumber: ["0000099999"], country: ["de"] }));
  assert.equal(stateOf(fields, "identifier"), "different");
  assert.equal(stateOf(fields, "country"), "different");
  assert.equal(findingSentence(fields[3]), "Vergi numarası: kayıtta 0000012788, listede 0000099999 (farklı).");
  assert.equal(countStates(fields, alignNames("Mavi Deniz", "Mavi Deniz")).different, 2);
});

test("puana etkisi olmayan alan bunu söyler", () => {
  assert.equal(effectText(null), "Puana etkisi yok");
  assert.match(effectText(-0.2), /^Puana -0,20$/);
});

test("baş harfler Türkçe büyütülür, bekleme süresi tek birimle yazılır", () => {
  assert.equal(initials("ipek ılgaz"), "İI");
  assert.equal(initials("selin.demir@example.com"), "SD");
  assert.equal(initials("Uğur Makine A.Ş."), "UM");
  assert.equal(initials("Mavi Deniz Turizm Ltd. Şti."), "MT");
  assert.equal(initials("A.Ş."), "AŞ");
  const now = new Date("2027-01-02T12:00:00Z");
  assert.equal(elapsed("2027-01-02T11:59:40Z", now), "az önce");
  assert.equal(elapsed("2027-01-02T09:00:00Z", now), "3 saat");
  assert.equal(elapsed("2026-12-29T12:00:00Z", now), "4 gün");
});
