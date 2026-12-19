import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FMTTO-03 (no database).
const out = await build({ entryPoints: ["lib/equipment.ts"], bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent" });
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const e = mod.exports;

const row = (itemId, ok = true, patch = {}) => ({ itemId, name: "Báscula", frequency: "DIARIO", ok, observation: "", correctiveAction: "", ...patch });
const input = (patch = {}) => ({ moduleId: "m", date: "2026-12-07", rows: [row("a")], ...patch });
const messages = (r) => r.error.issues.map((i) => i.message);

test("validation", () => {
  assert.equal(e.equipmentLogSchema.safeParse(input()).success, true);
  assert.ok(messages(e.equipmentLogSchema.safeParse(input({ rows: [] }))).includes("Revisa al menos un equipo"));
  assert.ok(messages(e.equipmentLogSchema.safeParse(input({ rows: [row("a"), row("a")] }))).includes("Un equipo aparece dos veces"));
  assert.ok(messages(e.equipmentLogSchema.safeParse(input({ date: "2999-01-01" }))).includes("La fecha no puede ser futura"));
  assert.equal(e.equipmentLogSchema.safeParse(input({ date: "2026-02-30" })).success, false);
});

test("a failure needs what happened and corrective action", () => {
  const bad = messages(e.equipmentLogSchema.safeParse(input({ rows: [row("a", false, { observation: "  " })] })));
  assert.ok(bad.includes("Describe qué pasó") && bad.includes("Escribe la acción correctiva"));
  assert.equal(e.equipmentLogSchema.safeParse(input({ rows: [row("a", false, { observation: "No enciende", correctiveAction: "Se llamó al técnico" })] })).success, true);
});

test("compliance only reaches 100 when everything works", () => {
  assert.equal(e.compliance([]), null);
  assert.equal(e.compliance([true, true]), 100);
  assert.equal(e.compliance([true, true, false]), 67);
  assert.equal(e.compliance([...Array(299).fill(true), false]), 99);
  assert.equal(e.compliance([false]), 0);
});

test("detects that the list changed; non-daily items may fail", () => {
  const items = [{ id: "a", name: "Báscula", frequency: "DIARIO" }, { id: "b", name: "Elevador", frequency: "SEMANAL" }];
  const weekly = (ok = true, patch = {}) => row("b", ok, { name: "Elevador", frequency: "SEMANAL", ...patch });
  assert.equal(e.rowsMismatch(items, [row("a")]), null);
  assert.equal(e.rowsMismatch(items, [row("a"), weekly(false)]), null);
  assert.match(e.rowsMismatch(items, [weekly()]), /Falta revisar: Báscula/);
  assert.match(e.rowsMismatch(items, [row("a"), row("z")]), /ya no está/);
  assert.match(e.rowsMismatch(items, [row("a"), weekly(true, { name: "Otro" })]), /Vuelve a confirmar: Elevador/);
});

test("non-daily: pending, reviewed, failed and overdue", () => {
  const item = { frequency: "SEMANAL", trackedSince: "2026-11-01" };
  const at = (iso, reviews, since = "2026-11-02") => e.reviewStatus(item, iso, reviews, since);
  assert.equal(e.isDue(at("2026-12-18", [])), true);
  assert.equal(at("2026-12-18", []).overdue, true);
  const ok = at("2026-12-18", [{ date: "2026-12-15", ok: true }]);
  assert.equal(e.isDue(ok), false);
  const failed = at("2026-12-18", [{ date: "2026-12-15", ok: false }]);
  assert.deepEqual([failed.failedOn, e.isDue(failed), failed.overdue], ["2026-12-15", true, false]);
  // Fixed later that week: no longer offered, whatever the order of the rows.
  assert.equal(e.isDue(at("2026-12-18", [{ date: "2026-12-16", ok: true }, { date: "2026-12-15", ok: false }])), false);
  // A backdated record cannot fix a later failure, and a past week does not carry over.
  assert.equal(e.isDue(at("2026-12-14", [{ date: "2026-12-15", ok: false }])), false);
  assert.equal(at("2026-12-18", [{ date: "2026-12-11", ok: false }]).failedOn, null);
});

test("initial list in the migration matches the paper", () => {
  const dir = readdirSync("prisma/migrations").find((d) => d.endsWith("_fmtto03_equipment"));
  const sql = readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8");
  const rows = [...sql.matchAll(/^ {2}\('([^']+)', '([^']+)', '([^']+)', (\d+), CURRENT_DATE\)/gm)];
  assert.equal(rows.length, 17);
  assert.equal(rows.filter((r) => r[3] === "DIARIO").length, 14);
  assert.deepEqual(rows.map((r) => Number(r[4])), rows.map((_, i) => i + 1));
  for (const r of rows) assert.equal(e.equipmentItemSchema.safeParse({ name: r[2], frequency: r[3] }).data?.name, r[2]);
});

test("filters ignore invalid values", () => {
  const f = e.parseEquipmentFilters({ view: "x", month: "2026-13", from: "2026-12-10", to: "2026-12-01", status: "nope" });
  assert.deepEqual(f, { view: "list", month: "", from: "2026-12-01", to: "2026-12-10", status: "all" });
  assert.equal(e.equipmentFiltersToSearch({ ...f, from: "", to: "", status: "issues" }), "status=issues");
});
