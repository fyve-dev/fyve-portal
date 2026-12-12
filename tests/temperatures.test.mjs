import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers and validation for FCAL-05 (no database).
async function load(entry) {
  const out = await build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent", jsx: "automatic" });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
  return mod.exports;
}
const t = await load("lib/temperatures.ts");
const k = await load("components/ui/numeric-keypad.tsx");

const OK = { "camara-1": 4, "camara-2": 5, "camara-3": 3, "camara-4": 6, "refri-1": 2, "refri-2": 7.5, "refri-3": 0, "congelador-1": -18 };
const reading = (unitKey, tempC, patch = {}) => ({ unitKey, tempC, outOfService: false, observation: "", correctiveAction: "", ...patch });
const all = (patch = {}) => Object.entries(OK).map(([key, v]) => (patch[key] ? { ...reading(key, v), ...patch[key] } : reading(key, v)));
const input = (readings, date = "2026-12-07", slot = 6) => ({ moduleId: "m", date, slot, readings });

test("eight units in the paper order", () => {
  assert.deepEqual(t.UNIT_KEYS, ["camara-1", "camara-2", "camara-3", "camara-4", "refri-1", "refri-2", "refri-3", "congelador-1"]);
});

test("range boundaries: 0–8 °C chilled, ≤ −4 °C frozen", () => {
  const cam = t.LIMITS.camara;
  const frz = t.LIMITS.congelador;
  assert.equal(t.inRange(cam, 0), true);
  assert.equal(t.inRange(cam, 8), true);
  assert.equal(t.inRange(cam, 8.1), false);
  assert.equal(t.inRange(cam, -0.5), false);
  assert.equal(t.inRange(frz, -4), true);
  assert.equal(t.inRange(frz, -18), true);
  assert.equal(t.inRange(frz, -2), false);
  assert.equal(t.rangeLabel(cam), "0 a 8 °C");
  assert.equal(t.rangeLabel(frz), "−4 °C o menos");
});

test("all eight in range passes", () => {
  const r = t.tempLogSchema.safeParse(input(all()));
  assert.equal(r.success, true);
  assert.ok(r.data.readings.every(t.readingConforms));
});

test("out of range needs observation and corrective action", () => {
  const bad = t.tempLogSchema.safeParse(input(all({ "camara-2": { tempC: 10 } })));
  assert.equal(bad.success, false);
  const msgs = bad.error.issues.map((i) => i.message);
  assert.ok(msgs.includes("Describe qué pasó"));
  assert.ok(msgs.includes("Escribe la acción correctiva"));
  const frz = t.tempLogSchema.safeParse(input(all({ "congelador-1": { tempC: -2, observation: " puerta  abierta ", correctiveAction: "Se cerró bien la puerta" } })));
  assert.equal(frz.success, true);
  assert.equal(frz.data.readings[7].observation, "puerta abierta");
  assert.equal(t.readingConforms(frz.data.readings[7]), false);
});

test("out of service has no temperature and needs an explanation", () => {
  const noText = t.tempLogSchema.safeParse(input(all({ "refri-3": { tempC: null, outOfService: true } })));
  assert.equal(noText.success, false);
  const ok = t.tempLogSchema.safeParse(input(all({ "refri-3": { tempC: null, outOfService: true, observation: "En reparación", correctiveAction: "Se reportó a mantenimiento" } })));
  assert.equal(ok.success, true);
  const mixed = t.tempLogSchema.safeParse(input(all({ "refri-3": { tempC: 4, outOfService: true, observation: "x", correctiveAction: "y" } })));
  assert.equal(mixed.success, false);
  const missingTemp = t.tempLogSchema.safeParse(input(all({ "refri-3": { tempC: null } })));
  assert.equal(missingTemp.success, false);
});

test("every unit exactly once, known units only", () => {
  assert.equal(t.tempLogSchema.safeParse(input(all().slice(0, 7))).success, false);
  assert.equal(t.tempLogSchema.safeParse(input([...all(), reading("camara-1", 4)])).success, false);
  assert.equal(t.tempLogSchema.safeParse(input([...all().slice(0, 7), reading("horno", 4)])).success, false);
});

test("dates, slots and physical limits", () => {
  assert.equal(t.tempLogSchema.safeParse(input(all(), "2999-01-01")).success, false);
  assert.equal(t.tempLogSchema.safeParse(input(all(), "2026-02-30")).success, false);
  assert.equal(t.tempLogSchema.safeParse(input(all(), "2026-12-07", 9)).success, false);
  assert.equal(t.tempLogSchema.safeParse(input(all(), "2026-12-07", 12)).success, true);
  assert.equal(t.tempLogSchema.safeParse(input(all({ "camara-1": { tempC: 45, observation: "x", correctiveAction: "y" } }))).success, false);
  assert.equal(t.tempLogSchema.safeParse(input(all({ "camara-1": { tempC: 4.25 } }))).success, false);
});

test("default slot follows Monterrey time", () => {
  // 13:00 UTC = 7:00 Monterrey (UTC−6) → 6:00; 16:00 UTC = 10:00 → 12:00.
  assert.equal(t.defaultSlot(new Date("2026-12-12T13:00:00Z")), 6);
  assert.equal(t.defaultSlot(new Date("2026-12-12T16:00:00Z")), 12);
});

test("keypad text → number", () => {
  assert.equal(t.parseTempText("-18"), -18);
  assert.equal(t.parseTempText("4.5"), 4.5);
  assert.equal(t.parseTempText("-"), null);
  assert.equal(t.parseTempText("4."), null);
  assert.equal(t.parseTempText(""), null);
});

test("keypad sign key toggles and keeps decimals", () => {
  assert.equal(k.applyKey("", "-", 1), "-");
  assert.equal(k.applyKey("-", "1", 1), "-1");
  assert.equal(k.applyKey("-1", "8", 1), "-18");
  assert.equal(k.applyKey("-18", "-", 1), "18");
  assert.equal(k.applyKey("-0", "5", 1), "-5");
  assert.equal(k.applyKey("-", ".", 1), "-0.");
  assert.equal(k.applyKey("-4.5", "1", 1), "-4.5");
  assert.equal(k.applyKey("3", "-", 1), "-3");
});

test("months, folio and filters", () => {
  assert.equal(t.monthDays("2026-02").length, 28);
  assert.equal(t.monthDays("2026-12")[30], "2026-12-31");
  assert.equal(t.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(t.shiftMonth("2026-01", -1), "2025-12");
  assert.equal(t.formatTempFolio(12), "FCAL-05 · 000012");
  assert.equal(t.formatTemp(-18), "−18 °C");
  const f = t.parseTempFilters({ view: "month", month: "2026-13", status: "dev", from: "2026-12-10", to: "2026-12-01" });
  assert.equal(f.view, "month");
  assert.equal(f.month, "");
  assert.equal(f.status, "dev");
  assert.equal(f.from, "2026-12-01");
  assert.equal(t.tempFiltersToSearch(t.EMPTY_TEMP_FILTERS), "");
});
