import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Exercise real validation/actions with isolated auth and transactional storage.
const state = {};
globalThis.__fyveSupplierTests = state;
const prisma = {
  supplier: {
    findUnique: async ({ where }) => {
      const s = state.supplier;
      return s && (where.id === s.id || where.code === s.code) ? structuredClone(s) : null;
    },
    create: async ({ data }) => {
      assert.equal(state.inTransaction, true);
      state.supplier = { id: "supplier", legalName: null, ...data };
      return structuredClone(state.supplier);
    },
    update: async ({ data }) => {
      assert.equal(state.inTransaction, true);
      state.lastSupplierUpdate = structuredClone(data);
      Object.assign(state.supplier, data);
      return structuredClone(state.supplier);
    },
  },
  auditLog: { create: async ({ data }) => {
    assert.equal(state.inTransaction, true);
    if (state.failAudit) throw new Error("Audit failed");
    state.audits.push(structuredClone(data));
  } },
  $transaction: async (fn) => {
    await state.beforeTransaction?.();
    const before = structuredClone({ supplier: state.supplier, audits: state.audits });
    state.inTransaction = true;
    try { return await fn(prisma); }
    catch (error) { Object.assign(state, before); throw error; }
    finally { state.inTransaction = false; }
  },
};
state.prisma = prisma;
const mocks = {
  "server-only": "",
  "./prisma": "export const prisma = globalThis.__fyveSupplierTests.prisma;",
  "./dal": 'export const requireCatalog = async () => { if (!globalThis.__fyveSupplierTests.admin) throw new Error("Forbidden"); return { id: "admin" }; };',
  "next/cache": "export const revalidatePath = () => {};",
};
const result = await build({
  stdin: { contents: 'export * from "./lib/catalog"; export { createSupplier, updateSupplier } from "./lib/catalog-actions";', resolveDir: process.cwd() },
  platform: "node", format: "cjs", bundle: true, write: false, packages: "external",
  plugins: [{ name: "supplier-test-boundaries", setup(builder) {
    builder.onResolve({ filter: /^(server-only|\.\/(prisma|dal)|next\/cache)$/ }, args =>
      Object.hasOwn(mocks, args.path) ? { path: args.path, namespace: "mock" } : undefined);
    builder.onLoad({ filter: /.*/, namespace: "mock" }, args => ({ contents: mocks[args.path], loader: "js" }));
  } }],
});
const compiled = { exports: {} };
new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const api = compiled.exports;
const input = changes => ({
  ...Object.fromEntries(api.SUPPLIER_OPTIONAL_FIELDS.filter(k => k !== "legalName").map(k => [k, ""])),
  code: "S1", name: "Frutas Don Pedro", ...changes,
});
beforeEach(() => Object.assign(state, { admin: true, supplier: null, audits: [], failAudit: false, inTransaction: false, beforeTransaction: null, lastSupplierUpdate: null }));

test("commercial name is required and fiscal name is optional, normalized and bounded", () => {
  assert.equal(api.supplierSchema.parse(input()).legalName, undefined);
  assert.equal(api.supplierSchema.parse(input({ legalName: "   " })).legalName, null);
  assert.equal(api.supplierSchema.parse(input({ legalName: "  Pedro   García López  " })).legalName, "Pedro García López");
  for (const name of ["", "   ", "a", "a".repeat(161)])
    assert.equal(api.supplierSchema.safeParse(input({ name })).success, false);
  assert.equal(api.supplierSchema.safeParse(input({ legalName: "a".repeat(161) })).success, false);
  assert.equal(api.supplierSchema.safeParse(input({ legalName: "a".repeat(160) })).success, true);
});

test("creating with either one or both names audits the saved data", async () => {
  for (const legalName of ["", "Pedro García López"]) {
    state.supplier = null;
    assert.equal((await api.createSupplier(input({ legalName }))).ok, true);
    assert.equal(state.supplier.name, "Frutas Don Pedro");
    assert.equal(state.supplier.legalName, legalName || null);
    assert.equal(state.audits.at(-1).after.legalName, legalName || null);
  }
});

test("edits audit both names; omitted fiscal name is preserved and explicit empty clears it", async () => {
  await api.createSupplier(input({ legalName: "Pedro García López" }));
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ name: "Frutas Pedro" }) })).ok, true);
  assert.equal(state.supplier.legalName, "Pedro García López");
  assert.equal(state.audits.at(-1).before.name, "Frutas Don Pedro");
  assert.equal(state.audits.at(-1).after.legalName, "Pedro García López");
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ legalName: "Otra razón social" }) })).ok, true);
  assert.equal(state.supplier.legalName, "Otra razón social");
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ legalName: "" }) })).ok, true);
  assert.equal(state.audits.at(-1).before.legalName, "Otra razón social");
  assert.equal(state.audits.at(-1).after.legalName, null);
  assert.equal(state.supplier.legalName, null);
});

test("omitting fiscal name on an unchanged supplier is a no-op", async () => {
  await api.createSupplier(input({ legalName: "Pedro García López" }));
  assert.equal((await api.updateSupplier({ id: "supplier", ...input() })).ok, true);
  assert.equal(state.audits.length, 1);
});

test("omitted fiscal name never overwrites another admin's concurrent save and audit uses the saved row", async () => {
  await api.createSupplier(input({ legalName: "Original razón social" }));
  for (const [index, optionalField] of [{}, { legalName: undefined }].entries()) {
    const concurrentName = `Razón social de otro administrador ${index}`;
    state.beforeTransaction = () => {
      state.supplier.legalName = concurrentName;
      state.beforeTransaction = null;
    };
    const name = `Nombre comercial actualizado ${index}`;
    assert.equal((await api.updateSupplier({ id: "supplier", ...input({ name, ...optionalField }) })).ok, true);
    assert.equal(Object.hasOwn(state.lastSupplierUpdate, "legalName"), false);
    assert.equal(state.supplier.legalName, concurrentName);
    assert.equal(state.supplier.name, name);
    assert.equal(state.audits.at(-1).after.legalName, concurrentName);
    assert.equal(state.audits.at(-1).after.name, name);
  }
});

test("invalid and unauthorized requests cannot change either name", async () => {
  await api.createSupplier(input({ legalName: "Pedro García López" }));
  const before = structuredClone(state.supplier);
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ name: "" }) })).ok, false);
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ legalName: "x".repeat(161) }) })).ok, false);
  state.admin = false;
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ legalName: "Changed" }) })).ok, false);
  assert.equal((await api.createSupplier(input({ code: "S2" }))).ok, false);
  assert.deepEqual(state.supplier, before);
  assert.equal(state.audits.length, 1);
});

test("audit failure rolls back fiscal name changes", async () => {
  await api.createSupplier(input({ legalName: "Pedro García López" }));
  state.failAudit = true;
  assert.equal((await api.updateSupplier({ id: "supplier", ...input({ legalName: "Changed" }) })).ok, false);
  assert.equal(state.supplier.legalName, "Pedro García López");
  assert.equal(state.audits.length, 1);
});

test("legacy Excel import preserves a manually saved fiscal name", async () => {
  const saved = { id: "existing", ...api.supplierSchema.parse(input({ legalName: "Pedro García López" })) };
  const created = [];
  const audits = [];
  let finished;
  const completion = new Promise(resolve => { finished = resolve; });
  const database = {
    supplier: {
      findMany: async () => [structuredClone(saved)],
      createMany: async ({ data }) => created.push(...data),
      update: async ({ data }) => Object.assign(saved, data),
    },
    auditLog: { create: async ({ data }) => audits.push(data) },
    $transaction: async fn => fn(database),
    $disconnect: async () => finished(),
  };
  globalThis.__fyveSupplierImportTests = { database };
  const boundaries = {
    "server-only": "",
    "../lib/prisma": "export const prisma = globalThis.__fyveSupplierImportTests.database;",
    "./prisma": "export const prisma = globalThis.__fyveSupplierImportTests.database;",
    "node:util": 'export const parseArgs = () => ({ values: { suppliers: "test.xlsx", "dry-run": false } });',
    "./xlsx-reader": 'export const readFirstSheet = async () => [["cve_prov", "nom_prov"], ["S1", "Nuevo nombre comercial"], ["S2", "Proveedor nuevo"]];',
  };
  const bundled = await build({
    entryPoints: ["scripts/import-catalogs.ts"], platform: "node", format: "cjs", bundle: true, write: false, packages: "external",
    plugins: [{ name: "import-test-boundaries", setup(builder) {
      builder.onResolve({ filter: /^(server-only|\.\.\/lib\/prisma|\.\/prisma|node:util|\.\/xlsx-reader)$/ }, args =>
        Object.hasOwn(boundaries, args.path) ? { path: args.path, namespace: "mock" } : undefined);
      builder.onLoad({ filter: /.*/, namespace: "mock" }, args => ({ contents: boundaries[args.path], loader: "js" }));
    } }],
  });
  const imported = { exports: {} };
  new Function("require", "module", "exports", bundled.outputFiles[0].text)(createRequire(import.meta.url), imported, imported.exports);
  await completion;
  assert.equal(saved.name, "Nuevo nombre comercial");
  assert.equal(saved.legalName, "Pedro García López");
  assert.equal(created.length, 1);
  assert.equal(created[0].legalName ?? null, null);
  assert.equal(audits[0].action, "catalog.import");
});
