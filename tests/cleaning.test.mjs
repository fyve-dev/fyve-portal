import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FCAL-14/15/16 (no database).
const out = await build({ entryPoints: ["lib/cleaning.ts"], bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent" });
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const c = mod.exports;

test("calendar periods", () => {
  assert.deepEqual(c.periodOf("SEMANAL", "2026-12-18"), { start: "2026-12-14", end: "2026-12-20" });
  assert.deepEqual(c.periodOf("SEMANAL", "2026-12-20"), { start: "2026-12-14", end: "2026-12-20" }); // Sunday closes the week
  assert.deepEqual(c.periodOf("QUINCENAL", "2026-12-15"), { start: "2026-12-01", end: "2026-12-15" });
  assert.deepEqual(c.periodOf("QUINCENAL", "2027-02-16"), { start: "2027-02-16", end: "2027-02-28" });
  assert.deepEqual(c.periodOf("MENSUAL", "2028-02-10"), { start: "2028-02-01", end: "2028-02-29" });
  assert.equal(c.historyStart("2027-01-20"), "2026-12-01");
});

const weekly = { frequency: "SEMANAL", trackedSince: "2026-11-01" };
test("pending, done and overdue", () => {
  const since = "2026-11-02";
  assert.deepEqual(c.periodStatus(weekly, "2026-12-18", ["2026-12-15"], since), { doneOn: "2026-12-15", due: "2026-12-20", overdue: false });
  // Done later in the same week still counts for a backdated record.
  assert.equal(c.periodStatus(weekly, "2026-12-14", ["2026-12-19"], since).doneOn, "2026-12-19");
  assert.equal(c.periodStatus(weekly, "2026-12-18", ["2026-12-09"], since).overdue, false);
  assert.equal(c.periodStatus(weekly, "2026-12-18", ["2026-12-05"], since).overdue, true);
});

test("nothing is overdue before the form or the activity existed", () => {
  assert.equal(c.periodStatus(weekly, "2026-12-18", [], null).overdue, false);
  assert.equal(c.periodStatus(weekly, "2026-12-18", [], "2026-12-09").overdue, false); // started mid-week
  assert.equal(c.periodStatus(weekly, "2026-12-18", [], "2026-12-07").overdue, true);
  assert.equal(c.periodStatus({ ...weekly, trackedSince: "2026-12-10" }, "2026-12-18", [], "2026-11-02").overdue, false);
});

const row = (itemId, done = true, patch = {}) => ({ itemId, name: "Pisos", frequency: "DIARIO", done, observation: "", correctiveAction: "", ...patch });
const input = (patch = {}) => ({ moduleId: "m", department: "FOOD_SERVICE", date: "2026-12-07", rows: [row("a")], workerIds: ["w"], ...patch });
const messages = (r) => r.error.issues.map((i) => i.message);

test("validation", () => {
  assert.equal(c.cleaningLogSchema.safeParse(input()).success, true);
  assert.ok(messages(c.cleaningLogSchema.safeParse(input({ rows: [] }))).includes("Marca al menos una actividad"));
  assert.ok(messages(c.cleaningLogSchema.safeParse(input({ workerIds: [] }))).includes("Elige quién limpió"));
  assert.ok(messages(c.cleaningLogSchema.safeParse(input({ rows: [row("a"), row("a")] }))).includes("Una actividad aparece dos veces"));
  assert.ok(messages(c.cleaningLogSchema.safeParse(input({ date: "2999-01-01" }))).includes("La fecha no puede ser futura"));
  assert.equal(c.cleaningLogSchema.safeParse(input({ department: "OTRO" })).success, false);
});

test("not done needs what happened and corrective action", () => {
  const bad = c.cleaningLogSchema.safeParse(input({ rows: [row("a", false, { observation: "   " })], workerIds: [] }));
  assert.ok(messages(bad).includes("Describe por qué no se realizó"));
  assert.ok(messages(bad).includes("Escribe la acción correctiva"));
  const explained = row("a", false, { observation: "No hubo agua", correctiveAction: "Se programó para hoy" });
  assert.equal(c.cleaningLogSchema.safeParse(input({ rows: [explained], workerIds: [] })).success, true);
  assert.equal(c.cleaningLogSchema.safeParse(input({ rows: [explained] })).success, false); // nobody cleaned
});

test("detects that the list changed", () => {
  const items = [{ id: "a", name: "Pisos", frequency: "DIARIO" }, { id: "b", name: "Techos", frequency: "MENSUAL" }];
  const monthly = (done = true) => row("b", done, { name: "Techos", frequency: "MENSUAL" });
  assert.equal(c.rowsMismatch(items, [row("a")]), null);
  assert.equal(c.rowsMismatch(items, [row("a", false), monthly()]), null);
  assert.match(c.rowsMismatch(items, [monthly()]), /Falta responder: Pisos/);
  assert.match(c.rowsMismatch(items, [row("a"), row("z")]), /ya no está/);
  assert.match(c.rowsMismatch(items, [row("a"), monthly(false)]), /no es diaria/);
  // Renamed or with another frequency since it was answered.
  assert.match(c.rowsMismatch(items, [row("a", true, { name: "Paredes" })]), /Vuelve a confirmar: Pisos/);
  assert.match(c.rowsMismatch(items, [row("a"), row("b", true, { name: "Techos", frequency: "SEMANAL" })]), /Vuelve a confirmar: Techos/);
  assert.notEqual(c.answerKey(items[0]), c.answerKey({ ...items[0], name: "Paredes" }));
});

test("rebuilds the list as it was", () => {
  const at = (d) => new Date(`2026-12-${d}T12:00:00Z`);
  const item = { name: "Techos y lámparas", frequency: "SEMANAL", active: false, createdAt: at("02") };
  const changes = [
    { at: at("05"), before: { name: "Techos", frequency: "MENSUAL" } },
    { at: at("15"), before: { active: false } },
    { at: at("10"), before: { active: true } },
    { at: at("20"), before: { active: true } },
  ];
  assert.equal(c.itemAt(item, changes, at("01")), null);
  assert.deepEqual(c.itemAt(item, changes, at("03")), { name: "Techos", frequency: "MENSUAL", active: true });
  assert.deepEqual(c.itemAt(item, changes, at("06")), { name: "Techos y lámparas", frequency: "SEMANAL", active: true });
  assert.equal(c.itemAt(item, changes, at("12")), null);
  assert.equal(c.itemAt(item, changes, at("16"))?.active, true);
  assert.equal(c.itemAt(item, changes, at("21")), null);
});

test("initial list in the migration matches departments, areas and the paper", () => {
  const dir = readdirSync("prisma/migrations").find((d) => d.endsWith("_fcal14_cleaning"));
  const sql = readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8");
  const rows = [...sql.matchAll(/^ {2}\('([^']+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)', \d+, CURRENT_DATE\)/gm)].map((m) => ({ id: m[1], department: m[2], areaKey: m[3], frequency: m[5] }));
  assert.equal(rows.length, 58);
  assert.equal(new Set(rows.map((r) => r.id)).size, 58);
  for (const r of rows) assert.ok(c.findArea(r.department, r.areaKey), r.id);
  for (const [k, d] of Object.entries(c.DEPARTMENTS)) for (const a of d.areas) assert.ok(rows.some((r) => r.department === k && r.areaKey === a.key), `${k} ${a.key}`);
  const daily = (k) => rows.filter((r) => r.department === k && r.frequency === "DIARIO").length;
  assert.deepEqual(["VENTA_GENERAL", "FOOD_SERVICE", "ADMINISTRACION"].map(daily), [10, 9, 12]);
});

test("filters ignore invalid values", () => {
  const f = c.parseCleaningFilters({ view: "x", department: "OTRO", month: "2026-13", from: "2026-12-10", to: "2026-12-01", status: "nope" });
  assert.deepEqual(f, { view: "list", department: "", month: "", from: "2026-12-01", to: "2026-12-10", status: "all" });
  assert.equal(c.cleaningFiltersToSearch({ ...f, from: "", to: "", department: "FOOD_SERVICE" }), "department=FOOD_SERVICE");
});
