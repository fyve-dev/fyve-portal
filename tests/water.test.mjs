import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FCAL-07 (no database).
async function load(entry) {
  const out = await build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent", jsx: "automatic" });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
  return mod.exports;
}
const w = await load("lib/water.ts");
const input = (patch = {}) => ({ moduleId: "m", date: "2026-12-07", chlorinePpm: 1, ph: 7.2, observation: "", correctiveAction: "", ...patch });
const messages = (patch) => w.waterSchema.safeParse(input(patch)).error?.issues.map((i) => i.message) ?? [];

test("levels follow the paper; only 0 and 3 ppm are out of range", () => {
  assert.deepEqual([...w.CHLORINE_LEVELS], [3, 1.5, 1, 0.5, 0.2, 0]);
  assert.deepEqual(w.CHLORINE_LEVELS.filter((l) => !w.chlorineOk(l)), [3, 0]);
});

test("pH limits are inclusive", () => {
  for (const ok of [6.5, 7, 8.5]) assert.equal(w.phOk(ok), true);
  for (const bad of [6.49, 8.51, 0, 14]) assert.equal(w.phOk(bad), false);
});

test("pH text states", () => {
  assert.equal(w.phState(""), "pending");
  assert.equal(w.phState("7."), "pending");
  assert.equal(w.phState("7.25"), "ok");
  assert.equal(w.phState("9"), "bad");
  assert.equal(w.phState("72"), "invalid");
});

test("in range needs no explanation", () => assert.deepEqual(messages(), []));

test("out of range (chlorine or pH) needs observation and action", () => {
  for (const patch of [{ chlorinePpm: 0 }, { chlorinePpm: 3 }, { ph: 6.4 }, { ph: 8.6 }, { chlorinePpm: 0, ph: 9 }]) {
    assert.deepEqual(messages(patch), ["Describe qué pasó", "Escribe la acción correctiva"]);
    assert.deepEqual(messages({ ...patch, observation: "  ", correctiveAction: "Ajuste" }), ["Describe qué pasó"]);
    assert.deepEqual(messages({ ...patch, observation: "Sin cloro", correctiveAction: "Ajuste" }), []);
  }
});

test("rejects values the kit or scale cannot give", () => {
  assert.equal(messages({ chlorinePpm: 0.8 }).includes("Elige uno de los valores del kit"), true);
  for (const ph of [-1, 14.1, 7.123, Number.NaN]) assert.notEqual(messages({ ph, observation: "a", correctiveAction: "b" }).length, 0);
});

test("rejects bad and future dates", () => {
  assert.deepEqual(messages({ date: "2026-02-30" }), ["Fecha inválida"]);
  assert.deepEqual(messages({ date: "2999-01-01" }), ["La fecha no puede ser futura"]);
});

test("filters: round trip, swapped dates and junk", () => {
  const f = w.parseWaterFilters({ from: "2026-12-05", to: "2026-12-01", status: "dev" });
  assert.deepEqual([f.from, f.to, f.status], ["2026-12-01", "2026-12-05", "dev"]);
  assert.equal(w.waterFiltersToSearch(f), "from=2026-12-01&to=2026-12-05&status=dev");
  assert.deepEqual(w.parseWaterFilters({ from: "x", month: "2026-13", status: "toString", view: "?" }), w.EMPTY_WATER_FILTERS);
});
