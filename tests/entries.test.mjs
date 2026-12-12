import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Pure helpers for Entradas folios and list filters (no database).
const out = await build({
  entryPoints: ["lib/entries.ts"],
  bundle: true, platform: "node", format: "cjs", write: false, packages: "external", logLevel: "silent",
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const e = mod.exports;

test("conformes keep the format key; no conformes get their own counter", () => {
  assert.equal(e.folioKey("FCAL-03", true), "FCAL-03");
  assert.equal(e.folioKey("FCAL-03", false), "FCAL-03-NC");
  assert.equal(e.folioKey("FCAL-04", false), "FCAL-04-NC");
});

test("NC folios are visibly different from conforme folios", () => {
  assert.equal(e.formatFolio("FCAL-03", 8, true), "FCAL-03 · 000008");
  assert.equal(e.formatFolio("FCAL-03", 3, false), "FCAL-03 · NC-000003");
  assert.equal(e.shortFolio(8, true), "#8");
  assert.equal(e.shortFolio(3, false), "NC-3");
});

test("estado defaults to Conformes and old links fall back to it", () => {
  assert.equal(e.EMPTY_FILTERS.status, "ok");
  assert.deepEqual(Object.keys(e.ENTRY_STATUS), ["ok", "nc", "void"]);
  assert.equal(e.parseEntryFilters({}).status, "ok");
  assert.equal(e.parseEntryFilters({ status: "all" }).status, "ok");
  assert.equal(e.parseEntryFilters({ status: "nc" }).status, "nc");
  assert.equal(e.parseEntryFilters({ status: "void" }).status, "void");
});

test("Conformes is not counted as an active filter nor written to the URL", () => {
  assert.equal(e.activeFilterCount(e.EMPTY_FILTERS), 0);
  assert.equal(e.filtersToSearch(e.EMPTY_FILTERS), "");
  assert.equal(e.activeFilterCount({ ...e.EMPTY_FILTERS, status: "nc" }), 1);
  assert.equal(e.filtersToSearch({ ...e.EMPTY_FILTERS, status: "void" }), "status=void");
});

test("lote = product code first, then the 3-digit julian day of the entry date", () => {
  assert.equal(e.buildLot("2026-12-08", "276"), "276-342");
  assert.equal(e.buildLot("2026-01-05", "109"), "109-005", "julian day is zero-padded to 3 digits");
  assert.equal(e.buildLot("2024-12-31", "1"), "1-366", "leap years reach day 366");
});

test("the lot caption names each part, and ignores anything not in the new format", () => {
  assert.equal(e.describeLot("276-342"), "Producto 276 · día 342");
  assert.equal(e.describeLot("7-005"), "Producto 7 · día 005");
  assert.equal(e.describeLot("342"), null);
  assert.equal(e.describeLot("276-34"), null);
});
