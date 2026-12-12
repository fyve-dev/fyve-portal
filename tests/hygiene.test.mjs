import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FCAL-02 (no database).
const out = await build({
  entryPoints: ["lib/hygiene.ts"],
  bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent",
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const h = mod.exports;

const ok = { clean: true, healthy: true, uniformPpe: true, noJewelry: true, handWashing: true, hairnetMask: true, shortNails: true };
const row = (workerId, patch = {}) => ({ workerId, ...ok, observation: "", correctiveAction: "", ...patch });
const input = (rows, date = "2026-12-07") => ({ moduleId: "m", date, rows });

test("seven criteria in the paper order", () => {
  assert.deepEqual(h.CRITERIA_KEYS, ["clean", "healthy", "uniformPpe", "noJewelry", "handWashing", "hairnetMask", "shortNails"]);
});

test("everyone OK passes and conforms", () => {
  const r = h.hygieneSchema.safeParse(input([row("a"), row("b")]));
  assert.equal(r.success, true);
  assert.equal(h.rowConforms(r.data.rows[0]), true);
});

test("a failed criterion needs both observation and corrective action", () => {
  const noText = h.hygieneSchema.safeParse(input([row("a", { shortNails: false })]));
  assert.equal(noText.success, false);
  const msgs = noText.error.issues.map((i) => i.message);
  assert.ok(msgs.includes("Describe qué no cumplió"));
  assert.ok(msgs.includes("Escribe la acción correctiva o preventiva"));

  const onlyObs = h.hygieneSchema.safeParse(input([row("a", { shortNails: false, observation: "uñas largas" })]));
  assert.equal(onlyObs.success, false);

  const full = h.hygieneSchema.safeParse(input([row("a", { shortNails: false, observation: "  uñas   largas ", correctiveAction: "Se corrigió en el momento" })]));
  assert.equal(full.success, true);
  assert.equal(full.data.rows[0].observation, "uñas largas");
  assert.equal(h.rowConforms(full.data.rows[0]), false);
});

test("the same worker cannot appear twice, and at least one is required", () => {
  assert.equal(h.hygieneSchema.safeParse(input([row("a"), row("a")])).success, false);
  assert.equal(h.hygieneSchema.safeParse(input([])).success, false);
});

test("future and invalid dates are rejected", () => {
  assert.equal(h.hygieneSchema.safeParse(input([row("a")], "2999-01-01")).success, false);
  assert.equal(h.hygieneSchema.safeParse(input([row("a")], "2026-02-30")).success, false);
});

test("worker names are cleaned and need a real name", () => {
  assert.equal(h.workerNameSchema.parse("  Juan   Pérez "), "Juan Pérez");
  assert.equal(h.workerNameSchema.safeParse("J").success, false);
});

test("weeks run Monday to Sunday", () => {
  // 9 dic 2026 es miércoles.
  const w = h.weekDays("2026-12-09");
  assert.equal(w[0], "2026-12-07");
  assert.equal(w[6], "2026-12-13");
  assert.equal(h.weekDays("2026-12-13")[0], "2026-12-07"); // domingo pertenece a la misma semana
  assert.equal(h.shiftWeek("2026-12-09", -1), "2026-11-30");
  assert.equal(h.shiftWeek("2026-12-28", 1), "2027-01-04");
});

test("folio and initials", () => {
  assert.equal(h.formatHygieneFolio(12), "FCAL-02 · 000012");
  assert.equal(h.initials("juan pérez lópez"), "JP");
  assert.equal(h.initials("Ana"), "A");
});

test("list filters ignore junk and keep defaults out of the URL", () => {
  const f = h.parseHygieneFilters({ view: "week", week: "2026-12-09", status: "nope", from: "2026-12-10", to: "2026-12-01" });
  assert.equal(f.view, "week");
  assert.equal(f.status, "all");
  assert.equal(f.from, "2026-12-01");
  assert.equal(f.to, "2026-12-10");
  assert.equal(h.hygieneFiltersToSearch(h.EMPTY_HYGIENE_FILTERS), "");
  assert.equal(h.hygieneFiltersToSearch({ ...h.EMPTY_HYGIENE_FILTERS, status: "obs" }), "status=obs");
});
