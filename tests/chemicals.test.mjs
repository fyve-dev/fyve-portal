import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FCAL-27 and module folders (no database).
async function load(entry) {
  const out = await build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent", jsx: "automatic", alias: { "@": "." } });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
  return mod.exports;
}
const c = await load("lib/chemicals.ts");
const m = await load("lib/modules.ts");
const b = await load("lib/breadcrumbs.ts");

const at = (s) => new Date(`2026-12-01T${s}:00-06:00`);
let n = 0;
const mv = (type, quantity, time, created = time) => ({ id: `m${++n}`, type, quantity, occurredAt: at(time), createdAt: at(created) });

test("entries add, exits subtract, a count sets the balance", () => {
  const list = [mv("ENTRADA", 5000, "08:00"), mv("SALIDA", 1200, "09:00"), mv("AJUSTE", 3500, "10:00"), mv("SALIDA", 500, "11:00")];
  assert.equal(c.runningBalances(list).balance, 3000);
  assert.equal(c.runningBalances([...list].reverse()).balance, 3000);
  assert.equal(c.runningBalances(list).firstNegative, null);
});

test("a late capture before a count does not change today's balance", () => {
  const list = [mv("ENTRADA", 5000, "08:00"), mv("AJUSTE", 3500, "10:00")];
  assert.equal(c.runningBalances([...list, mv("SALIDA", 700, "09:00", "12:00")]).balance, 3500);
});

test("same minute: capture order decides", () => {
  const count = { ...mv("AJUSTE", 1000, "10:00"), createdAt: new Date(at("10:00").getTime() + 20_000) };
  const exit = { ...mv("SALIDA", 300, "10:00"), createdAt: new Date(at("10:00").getTime() + 40_000) };
  assert.equal(c.runningBalances([exit, count]).balance, 700);
});

test("available stock looks at that moment and everything after it", () => {
  const list = [mv("ENTRADA", 1000, "08:00"), mv("SALIDA", 900, "10:00")];
  assert.equal(c.availableAt(list, mv("SALIDA", 1, "11:00")), 100);
  assert.equal(c.availableAt(list, mv("SALIDA", 1, "09:00")), 100); // the 10:00 exit already used the rest
  assert.equal(c.availableAt(list, mv("SALIDA", 1, "07:00")), 0);
  // a later entry does not make an earlier exit possible
  assert.equal(c.availableAt([...list, mv("ENTRADA", 5000, "12:00")], mv("SALIDA", 1, "11:00")), 100);
  // a later count cuts the dependency
  assert.equal(c.availableAt([mv("ENTRADA", 1000, "08:00"), mv("AJUSTE", 50, "10:00")], mv("SALIDA", 1, "09:00")), 1000);
});

test("a past exit is possible when only a later count emptied the stock", () => {
  const since = at("00:00");
  const list = [mv("ENTRADA", 1000, "08:00"), mv("SALIDA", 300, "09:00"), mv("AJUSTE", 0, "10:00")];
  assert.equal(c.runningBalances(list).balance, 0);
  assert.equal(c.peakAvailable(list, since), 700);
  assert.equal(c.peakAvailable(list, at("09:30")), 700); // still open between the exit and the count
  assert.equal(c.peakAvailable(list, at("10:30")), 0); // the count is older than the allowed window
  // without counts the past never allows more than today
  assert.equal(c.peakAvailable([mv("ENTRADA", 1000, "08:00"), mv("SALIDA", 900, "10:00")], since), 100);
  assert.equal(c.peakAvailable([], since), 0);
});

test("the server clock orders current movements around a count", () => {
  const now = new Date(at("10:00").getTime() + 30_000);
  const ahead = { date: "2026-12-01", time: "10:04" }; // an iPad four minutes ahead
  assert.deepEqual(c.resolveOccurredAt({ when: "now", ...ahead }, now), at("10:00"));
  assert.deepEqual(c.resolveOccurredAt({ when: "other", ...ahead }, now), at("10:00"));
  assert.deepEqual(c.resolveOccurredAt({ when: "other", date: "2026-12-01", time: "08:15" }, now), at("08:15"));
});

test("voiding an entry that was already used leaves a negative balance", () => {
  const entry = mv("ENTRADA", 1000, "08:00");
  const list = [entry, mv("SALIDA", 400, "09:00"), mv("ENTRADA", 1000, "10:00")];
  assert.equal(c.runningBalances(list.filter((x) => x !== entry)).firstNegative.balance, -400);
});

test("amounts are exact integers", () => {
  assert.equal(c.parseAmount("1.5", "big"), 1500);
  assert.equal(c.parseAmount("1.005", "big"), 1005);
  assert.equal(c.parseAmount(".25", "big"), 250);
  assert.equal(c.parseAmount("250", "base"), 250);
  assert.equal(c.parseAmount("1.5", "base"), null);
  assert.equal(c.parseAmount("", "base"), null);
  assert.equal(c.formatAmount(200, "ML"), "200 ml");
  assert.equal(c.formatAmount(1500, "ML"), "1.5 L");
  assert.equal(c.formatAmount(2000, "G"), "2 kg");
});

test("Monterrey time round-trips and day ranges cover the local day", () => {
  const d = c.localToDate("2026-12-08", "23:30");
  assert.equal(d.toISOString(), "2026-12-09T05:30:00.000Z");
  assert.equal(c.dayOf(d), "2026-12-08");
  assert.equal(c.timeOf(d), "23:30");
  assert.equal(c.timeOf(c.localToDate("2026-12-08", "00:05")), "00:05");
  const r = c.dayRange("2026-12-08", "2026-12-08");
  assert.ok(d >= r.gte && d < r.lt);
  assert.deepEqual(Object.keys(c.dayRange("2026-12-08", "")), ["gte"]); // open end
  assert.deepEqual(Object.keys(c.dayRange("", "2026-12-08")), ["lt"]);
});

const now = new Date();
const base = { moduleId: "m", type: "SALIDA", chemicalId: "c", quantity: 100, workerId: "w", areaId: "a", when: "other", date: c.dayOf(now), time: c.timeOf(now), observations: " " };
const firstError = (patch) => c.movementSchema.safeParse({ ...base, ...patch }).error?.issues[0].message;

test("movement validation", () => {
  assert.equal(c.movementSchema.safeParse(base).success, true);
  assert.equal(c.movementSchema.parse(base).observations, null);
  assert.equal(firstError({ areaId: "" }), "Elige el área de uso");
  assert.equal(firstError({ type: "ENTRADA", areaId: "" }), undefined);
  assert.equal(firstError({ quantity: 0 }), "La cantidad debe ser mayor a 0");
  assert.ok(firstError({ quantity: 1.5 }));
  assert.ok(firstError({ quantity: 10_000_001 }));
  assert.equal(firstError({ type: "AJUSTE" }), "Elige entrada o salida");
  assert.equal(firstError({ time: "25:00" }), "Hora inválida");
  assert.equal(firstError({ date: "2026-02-31" }), "Fecha inválida");
  assert.equal(firstError({ when: "now", date: "", time: "" }), undefined);
  const tomorrow = new Date(now.getTime() + 86_400_000);
  assert.equal(firstError({ date: c.dayOf(tomorrow) }), "La fecha y hora no pueden ser futuras");
  assert.match(firstError({ date: c.dayOf(new Date(now.getTime() - 40 * 86_400_000)) }), /últimos 31 días/);
});

test("filters ignore invalid values and round-trip", () => {
  const f = c.parseChemFilters({ view: "log", type: "toString", chemical: "a b", from: "2026-12-05", to: "2026-12-01", status: "void" });
  assert.deepEqual([f.view, f.type, f.chemical, f.from, f.to, f.status], ["log", "all", "", "2026-12-01", "2026-12-05", "void"]);
  assert.deepEqual(c.parseChemFilters(Object.fromEntries(new URLSearchParams(c.chemFiltersToSearch(f)))), f);
});

test("only module 04 has folders and breadcrumbs go through them", () => {
  assert.deepEqual(m.sectionsForModule("04").map((s) => s.key), ["4.1", "4.2"]);
  assert.equal(m.sectionsForModule("05").length, 0);
  assert.equal(m.findSection("05", "4.2"), undefined);
  const mods = [{ number: "04", name: "POES y químicos", slug: "04-poes" }];
  const labels = (p) => b.buildBreadcrumbs(p, mods).map((x) => x.label);
  assert.deepEqual(labels("/m/04-poes/quimicos/nueva"), ["Inicio", "Módulos", "04. POES y químicos", "4.2 Químicos", "Despacho", "Nuevo movimiento"]);
  assert.deepEqual(labels("/m/04-poes/carpeta/poes"), ["Inicio", "Módulos", "04. POES y químicos", "4.1 POES"]);
});
