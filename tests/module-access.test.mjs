import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { build } from "esbuild";

// Bundle the real server code with auth/database boundaries replaced in memory.
// No database, network, browser, or environment credentials are used by these tests.
const state = {};
globalThis.__fyvePermissionTests = state;
const mocks = {
  "server-only": "",
  "@vercel/blob/client": "export const handleUpload = async ({body, onBeforeGenerateToken}) => onBeforeGenerateToken(body.pathname, body.clientPayload);",
  "@/lib/prisma": "export const prisma = globalThis.__fyvePermissionTests.prisma;",
  "next/headers": "export const headers = async () => new Headers();",
  "next/cache": "export const revalidatePath = (...args) => globalThis.__fyvePermissionTests.invalidations.push(args);",
  "next/navigation": 'export const forbidden = () => { throw new Error("Forbidden"); }; export const redirect = () => { throw new Error("Login required"); }; export const notFound = () => { throw new Error("Not found"); };',
  "better-auth/crypto": 'export const hashPassword = async () => "unused";',
  "./auth": "export const auth = { api: { getSession: async () => globalThis.__fyvePermissionTests.session } };",
  "./prisma": "export const prisma = globalThis.__fyvePermissionTests.prisma;",
};
state.prisma = {
  user: {
    findUnique: async () => state.targetUser,
    update: async ({ data }) => { state.writes++; Object.assign(state.targetUser, data); },
  },
  module: {
    findMany: async () => state.modules,
    findUnique: async () => state.modules[0],
    findFirst: async () => state.modules[0],
  },
  moduleAccess: {
    findUnique: async ({ where }) => state.records.find(r => r.moduleId === where.userId_moduleId.moduleId) ?? null,
    findMany: async () => structuredClone(state.records),
    upsert: async ({ where, create, update }) => {
      state.writes++;
      const existing = state.records.find(r => r.moduleId === where.userId_moduleId.moduleId);
      if (existing) Object.assign(existing, update);
      else state.records.push({ canSignAsInspector: false, canApprove: false, ...create });
    },
  },
  document: {
    findUnique: async () => state.document,
    update: async ({ data }) => { state.writes++; Object.assign(state.document, data); },
  },
  product: { findUnique: async () => ({ id: "p1", code: "276", name: "Limón", active: true }), update: async () => { state.writes++; } },
  supplier: { findUnique: async () => ({ id: "s1", code: "1", name: "Proveedor", active: true }), update: async () => { state.writes++; } },
  // Contador de folios: guarda la llave usada y lleva un consecutivo por llave.
  $queryRaw: async (_strings, key) => {
    state.counterKeys.push(key);
    state.counters[key] = (state.counters[key] ?? 0) + 1;
    return [{ value: state.counters[key] }];
  },
  stockEntry: {
    create: async ({ data }) => { state.writes++; return { id: `entry-${state.writes}`, ...data }; },
    findUnique: async () => state.entry,
    updateMany: async ({ data }) => {
      state.writes++;
      if (state.entry.voidedAt) return { count: 0 };
      Object.assign(state.entry, data);
      return { count: 1 };
    },
  },
  auditLog: { create: async ({ data }) => {
    assert.equal(state.inTransaction, true, "audit must share the mutation transaction");
    if (state.failAudit === true || state.failAudit === data.action) throw new Error("Audit failed");
    state.audits.push(structuredClone(data));
  } },
  $transaction: async (fn) => {
    const before = structuredClone({ targetUser: state.targetUser, records: state.records, entry: state.entry, document: state.document, audits: state.audits });
    state.inTransaction = true;
    try { return await fn(state.prisma); }
    catch (error) { Object.assign(state, before); throw error; }
    finally { state.inTransaction = false; }
  },
};
const result = await build({
  stdin: {
    contents: 'export * from "./lib/module-access"; export * from "./lib/entries"; export * from "./lib/entry-draft"; export * from "./lib/breadcrumbs"; export * from "./lib/dal"; export * from "./lib/users-actions"; export * from "./lib/catalog-actions"; export * from "./lib/entries-actions"; export { updateDocument } from "./lib/documents-actions"; export { POST as uploadToken } from "./app/api/blob/upload/route";',
    resolveDir: process.cwd(),
  },
  platform: "node", format: "cjs", bundle: true, write: false, packages: "external",
  plugins: [{ name: "permission-test-boundaries", setup(build) {
    build.onResolve({ filter: /^(server-only|next\/(headers|cache|navigation)|@vercel\/blob\/client|@\/lib\/prisma|better-auth\/crypto|\.\/(auth|prisma))$/ }, args =>
      Object.hasOwn(mocks, args.path) ? { path: args.path, namespace: "mock" } : undefined);
    build.onLoad({ filter: /.*/, namespace: "mock" }, args => ({ contents: mocks[args.path], loader: "js" }));
  } }],
});
const compiled = { exports: {} };
new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const api = compiled.exports;
const admin = { id: "admin", name: "Admin", role: "admin", username: "admin" };
const employee = { id: "employee", name: "Employee", role: "employee", username: "employee", canManageProducts: false, canManageSuppliers: false };
const noCatalogs = { canManageProducts: false, canManageSuppliers: false };
const record = (changes = {}) => ({ moduleId: "m1", canView: true, canUploadDocs: false, canSubmitForms: false, canSignAsInspector: true, canApprove: true, ...changes });
const permissions = mode => ({ canView: mode !== "none", canUploadDocs: ["documents", "both"].includes(mode), canSubmitForms: ["forms", "both"].includes(mode) });
const input = mode => ({ userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", ...permissions(mode) }, { moduleId: "m2", ...permissions("none") }] });

beforeEach(() => Object.assign(state, {
  session: { user: admin }, targetUser: { ...employee },
  modules: [{ id: "m1", number: "05", slug: "05-almacen" }, { id: "m2", number: "01", slug: "01-control" }],
  document: { id: "doc", moduleId: "m1", code: "DOC", title: "Antes", description: null, type: "MANUAL", status: "VIGENTE" },
  records: [record()], entry: { id: "entry", voidedAt: null, formatCode: "FCAL-04", folio: 1, productName: "Limón" },
  audits: [], invalidations: [], writes: 0, inTransaction: false, failAudit: false,
  counterKeys: [], counters: {},
}));

test("checkbox changes keep document and form permissions independent", () => {
  const view = permissions("view");
  assert.deepEqual(api.setModulePermission(view, "canSubmitForms", true), permissions("forms"));
  assert.deepEqual(api.setModulePermission(view, "canUploadDocs", true), permissions("documents"));
  assert.deepEqual(api.setModulePermission(permissions("none"), "canSubmitForms", true), permissions("forms"));
  assert.deepEqual(api.setModulePermission(permissions("none"), "canUploadDocs", true), permissions("documents"));
  assert.deepEqual(api.setModulePermission(permissions("both"), "canView", false), permissions("none"));
  assert.deepEqual(api.setModulePermission(permissions("both"), "canUploadDocs", false), permissions("forms"));
  assert.deepEqual(api.setModulePermission(permissions("both"), "canSubmitForms", false), permissions("documents"));
});

test("legacy flags do not grant access; visibility gates every combination", () => {
  assert.deepEqual(api.modulePermissions(null), permissions("none"));
  for (const canView of [false, true]) for (const canUploadDocs of [false, true]) for (const canSubmitForms of [false, true]) {
    assert.deepEqual(api.modulePermissions(record({ canView, canUploadDocs, canSubmitForms })),
      { canView, canUploadDocs: canView && canUploadDocs, canSubmitForms: canView && canSubmitForms });
  }
});

test("both DAL entry points preserve form-only access without document management", async () => {
  state.session = { user: employee };
  state.records = [record({ canSubmitForms: true })];
  assert.deepEqual(await api.getModulePerms({ isAdmin: false, id: employee.id }, "m1"), permissions("forms"));
  assert.deepEqual((await api.requireModule("05-almacen")).perms, permissions("forms"));
});

test("DAL denies invisible or missing access, including leftover legacy grants", async () => {
  state.session = { user: employee };
  state.records = [record({ canView: false, canSubmitForms: true })];
  assert.equal(await api.getModulePerms({ isAdmin: false, id: employee.id }, "m1"), null);
  await assert.rejects(api.requireModule("05-almacen"), /Forbidden/);
  state.records = [];
  assert.equal(await api.getModulePerms({ isAdmin: false, id: employee.id }, "m1"), null);
});

test("administrator access does not depend on module permission rows", async () => {
  state.records = [];
  assert.deepEqual((await api.requireModule("05-almacen")).perms, permissions("both"));
  assert.deepEqual(await api.getModulePerms({ isAdmin: true }, "m1"), permissions("both"));
});

test("employees and signed-out callers cannot forge permission saves", async () => {
  for (const session of [{ user: employee }, null]) {
    state.session = session;
    assert.equal((await api.saveModuleAccess(input("forms"))).ok, false);
  }
  assert.equal(state.writes, 0);
  assert.equal(state.audits.length, 0);
});

test("malformed permissions, obsolete levels, duplicates, unknown and missing modules are rejected", async () => {
  for (const value of [
    { userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", level: "forms" }] }, { ...input("forms"), canApprove: true },
    { userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", canView: true }] },
    { userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", ...permissions("view") }] },
    { userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", ...permissions("view") }, { moduleId: "m1", ...permissions("forms") }] },
    { userId: "employee", catalogs: noCatalogs, rows: [{ moduleId: "m1", ...permissions("view") }, { moduleId: "unknown", ...permissions("forms") }] },
  ]) assert.equal((await api.saveModuleAccess(value)).ok, false);
  assert.equal(state.writes, 0);
  assert.equal(state.audits.length, 0);
});

test("saving form-only access preserves independent and legacy flags with before/after auditing", async () => {
  assert.equal((await api.saveModuleAccess(input("forms"))).ok, true);
  assert.deepEqual(state.records[0], record({ canSubmitForms: true }));
  assert.equal(state.records.length, 1, "unused modules need no new rows");
  assert.deepEqual(state.audits[0].before, [record()]);
  assert.deepEqual(state.audits[0].after, state.records);
  assert.deepEqual(state.invalidations, [["/", "layout"]]);
});

test("revocation clears active flags without deleting rows or legacy values", async () => {
  assert.equal((await api.saveModuleAccess(input("none"))).ok, true);
  assert.deepEqual(state.records, [record({ canView: false })]);
});

test("new grants are created and downgrades remove excess capabilities", async () => {
  state.records = [];
  assert.equal((await api.saveModuleAccess(input("forms"))).ok, true);
  assert.equal(state.records[0].canSignAsInspector, false);
  assert.equal(state.records[0].canApprove, false);
  assert.equal((await api.saveModuleAccess(input("documents"))).ok, true);
  assert.equal(state.records[0].canSubmitForms, false);
  assert.equal((await api.saveModuleAccess(input("view"))).ok, true);
  assert.equal(state.records[0].canUploadDocs, false);
});

test("an audit failure rolls back access changes", async () => {
  state.failAudit = true;
  assert.equal((await api.saveModuleAccess(input("forms"))).ok, false);
  assert.deepEqual(state.records, [record()]);
  assert.equal(state.audits.length, 0);
  assert.equal(state.invalidations.length, 0);
});

test("missing users and administrator targets cannot receive module overrides", async () => {
  for (const user of [null, admin]) {
    state.targetUser = user;
    assert.equal((await api.saveModuleAccess(input("forms"))).ok, false);
  }
  assert.equal(state.writes, 0);
});

test("employees cannot annul records even with every legacy flag enabled", async () => {
  state.session = { user: employee };
  state.records = [record({ canUploadDocs: true, canSubmitForms: true })];
  assert.equal((await api.voidEntry({ id: "entry", reason: "Duplicado" })).ok, false);
  assert.equal(state.entry.voidedAt, null);
  assert.equal(state.writes, 0);
});

test("administrators annul with an audit record; repeated annulment is rejected", async () => {
  assert.equal((await api.voidEntry({ id: "entry", reason: "Duplicado" })).ok, true);
  assert.ok(state.entry.voidedAt instanceof Date);
  assert.equal(state.audits[0].action, "entry.void");
  assert.equal((await api.voidEntry({ id: "entry", reason: "Duplicado" })).ok, false);
  assert.equal(state.audits.length, 1);
});

test("document-only and read-only users cannot submit a form via server action", async () => {
  const entry = { moduleId: "m1", line: "VENTA_GENERAL", date: "2026-01-01", docType: "FACTURA", docNumber: "1", productId: "p1", supplierId: "s1", unit: "CAJA", quantity: "1", unitPrice: "10", transportNoPests: true, transportClean: true, productNoPests: true, productClean: true, productTemperature: true, productOdorColor: true, observations: "" };
  state.session = { user: employee };
  for (const canUploadDocs of [false, true]) {
    state.records = [record({ canUploadDocs })];
    assert.match((await api.createEntry(entry)).error, /No tienes permiso/);
  }
  assert.equal(state.writes, 0);
});


test("read-only and invisible users cannot edit documents through a direct action", async () => {
  state.session = { user: employee };
  for (const canView of [false, true]) {
    state.records = [record({ canView })];
    const result = await api.updateDocument({ documentId: "doc", code: "DOC", title: "Después", type: "MANUAL", status: "VIGENTE" });
    assert.match(result.error, /No tienes permiso/);
  }
  assert.equal(state.writes, 0);
});

test("only document permissions allow document edits, even when forms are enabled", async () => {
  state.session = { user: employee };
  const change = { documentId: "doc", code: "DOC", title: "Después", type: "MANUAL", status: "VIGENTE" };
  state.records = [record({ canSubmitForms: true })];
  assert.match((await api.updateDocument(change)).error, /No tienes permiso/);
  for (const canSubmitForms of [false, true]) {
    state.records = [record({ canUploadDocs: true, canSubmitForms })];
    assert.equal((await api.updateDocument(change)).ok, true);
  }
  assert.equal(state.audits.length, 2);
  assert.equal(state.audits[0].action, "document.update");
});

test("upload token callback enforces independent document access without issuing real tokens", async () => {
  state.session = { user: employee };
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_token"; // el SDK está simulado; solo evita el chequeo de config
  const request = () => new Request("http://localhost/api/blob/upload", { method: "POST", body: JSON.stringify({ pathname: "docs/05/test.pdf", clientPayload: JSON.stringify({ moduleId: "m1" }) }) });
  assert.equal((await api.uploadToken(request())).status, 400);
  state.records = [record({ canSubmitForms: true })];
  assert.equal((await api.uploadToken(request())).status, 400);
  state.records = [record({ canUploadDocs: true })];
  assert.equal((await api.uploadToken(request())).status, 200);
  state.records = [record({ canView: false, canSubmitForms: true })];
  assert.equal((await api.uploadToken(request())).status, 400);
});

test("upload token route explains a missing Blob token in Spanish", async () => {
  state.session = { user: employee };
  state.records = [record({ canUploadDocs: true })];
  const saved = process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  const silenced = console.error;
  console.error = () => {};
  try {
    const res = await api.uploadToken(new Request("http://localhost/api/blob/upload", { method: "POST", body: "{}" }));
    assert.equal(res.status, 500);
    assert.match((await res.json()).error, /almacenamiento de archivos no está configurado/);
  } finally {
    console.error = silenced;
    process.env.BLOB_READ_WRITE_TOKEN = saved;
  }
});


test("server enables viewing for either write permission without granting the other", async () => {
  for (const key of ["canSubmitForms", "canUploadDocs"]) {
    const value = input("none");
    value.rows[0][key] = true;
    assert.equal((await api.saveModuleAccess(value)).ok, true);
    assert.deepEqual(api.modulePermissions(state.records[0]), { ...permissions("view"), [key]: true });
  }
});


const validEntry = overrides => ({
  moduleId: "m1", line: "VENTA_GENERAL", date: "2024-02-29", docType: "FACTURA", docNumber: "A1",
  productId: "p1", supplierId: "s1", unit: "KILOGRAMO", quantity: "1", unitPrice: "10",
  transportNoPests: true, transportClean: true, productNoPests: true, productClean: true,
  productTemperature: true, productOdorColor: true, observations: "", ...overrides,
});

test("keypad decimal text is normalized consistently for display and server validation", () => {
  const parsed = api.entrySchema.parse(validEntry({ quantity: ".5", unitPrice: "12." }));
  assert.equal(parsed.quantity, "0.5");
  assert.equal(parsed.unitPrice, "12");
  assert.equal(api.computeTotal(".5", "12."), 6);
  assert.equal(api.entrySchema.parse(validEntry({ unit: "CAJA", quantity: "12." })).quantity, "12");
  assert.equal(api.entrySchema.parse(validEntry({ quantity: "000.500" })).quantity, "0.5");
});

test("malformed values and fractional whole units remain invalid", () => {
  for (const quantity of [".", "-1", "1e3", "1..2", "1.0001", "1000000000"])
    assert.equal(api.entrySchema.safeParse(validEntry({ quantity })).success, false);
  assert.equal(api.entrySchema.safeParse(validEntry({ unit: "CAJA", quantity: ".5" })).success, false);
  assert.equal(api.entrySchema.safeParse(validEntry({ unitPrice: "1.001" })).success, false);
});

test("impossible dates cannot reach a mutation or silently roll into another month", async () => {
  for (const date of ["2026-02-31", "2026-04-31", "2026-02-29", "2026-00-15", "2026-13-01"]) {
    assert.equal(api.isRealISO(date), false);
    const result = await api.createEntry(validEntry({ date }));
    assert.equal(result.ok, false);
    assert.match(result.error, /Fecha inválida/);
  }
  assert.equal(api.isRealISO("2024-02-29"), true);
  assert.equal(state.writes, 0);
});

test("large totals use exact arithmetic and are bounded by Decimal(14,2)", async () => {
  assert.equal(api.computeTotalCents("0.005", "1"), BigInt(1));
  assert.equal(api.computeTotalCents("999999999.999", "1000"), BigInt("99999999999900"));
  assert.equal(api.entrySchema.safeParse(validEntry({ quantity: "999999999.999", unitPrice: "1000" })).success, true);
  const result = await api.createEntry(validEntry({ quantity: "1000000", unitPrice: "1000000" }));
  assert.equal(result.ok, false);
  assert.match(result.error, /total no puede superar/);
  assert.equal(state.writes, 0);
});

test("quantity step and server share the same limit and normalization rules", () => {
  const normalized = api.entryNumbersSchema.parse({ unit: "KILOGRAMO", quantity: ".5", unitPrice: "12." });
  assert.deepEqual(normalized, { unit: "KILOGRAMO", quantity: "0.5", unitPrice: "12" });
  const overflow = api.entryNumbersSchema.safeParse({ unit: "KILOGRAMO", quantity: "1000000", unitPrice: "1000000" });
  assert.equal(overflow.success, false);
  assert.deepEqual(overflow.error.issues.map(i => i.path[0]), ["quantity", "unitPrice"]);
});

const draftData = { today: "2026-12-09", products: [{ id: "p1" }], suppliers: [{ id: "s1" }] };
const draft = { step: 5, productId: "p1", supplierId: "s1", date: "2026-12-08" };

test("draft recovery returns to the first missing catalog selection", () => {
  assert.deepEqual(api.recoverEntryDraft(draft, draftData), draft);
  assert.deepEqual(api.recoverEntryDraft(draft, { ...draftData, products: [] }), { ...draft, step: 1, productId: "" });
  assert.deepEqual(api.recoverEntryDraft(draft, { ...draftData, suppliers: [] }), { ...draft, step: 2, supplierId: "" });
  assert.deepEqual(api.recoverEntryDraft(draft, { ...draftData, products: [], suppliers: [] }), { ...draft, step: 1, productId: "", supplierId: "" });
  assert.equal(draft.step, 5, "stored data is not mutated");
});

test("draft recovery repairs invalid dates and keeps earlier unfinished steps", () => {
  assert.equal(api.recoverEntryDraft({ ...draft, date: "2026-02-31" }, draftData).step, 0);
  assert.equal(api.recoverEntryDraft({ ...draft, date: "2026-12-10" }, draftData).date, draftData.today);
  assert.equal(api.recoverEntryDraft({ ...draft, step: 0 }, { ...draftData, products: [] }).step, 0);
});

test("breadcrumbs identify nested forms, administration and numbered modules without exposing IDs", () => {
  const modules = [{ number: "05", name: "Almacén (MP y PT)", slug: "05-almacen" }];
  assert.deepEqual(api.buildBreadcrumbs("/m/05-almacen/entradas/nueva", modules).map(c => c.label),
    ["Inicio", "Módulos", "05. Almacén (MP y PT)", "Entradas", "Nueva entrada"]);
  const user = api.buildBreadcrumbs("/admin/usuarios/private-id", modules);
  assert.equal(user.at(-1).label, "Detalle del usuario");
  assert.equal(user.at(-2).href, "/admin/usuarios");
  assert.equal(api.buildBreadcrumbs("/m/05-almacen", []).at(-1).label, "Módulo");
});

test("catalog import CLI can load the shared server audit helper without connecting to a database", () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.DATABASE_URL_UNPOOLED;
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/import-catalogs.ts"], { env, encoding: "utf8", timeout: 10000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Uso: npm run db:import/);
  assert.doesNotMatch(result.stderr, /cannot be imported|PrismaClientInitializationError|ERR_/);
});

test("conformes and no conformes draw folios from separate counters", async () => {
  const ok = await api.createEntry(validEntry());
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data, { id: ok.data.id, folio: 1, formatCode: "FCAL-04", lot: "276-060", conforming: true });

  const nc = await api.createEntry(validEntry({ productClean: false, observations: "Producto sucio" }));
  assert.equal(nc.ok, true);
  assert.equal(nc.data.conforming, false);
  assert.equal(nc.data.folio, 1, "the first no conforme starts its own sequence");

  const ok2 = await api.createEntry(validEntry());
  assert.equal(ok2.data.folio, 2, "no conformes do not consume conforme folios");
  assert.deepEqual(state.counterKeys, ["FCAL-04", "FCAL-04-NC", "FCAL-04"]);
  assert.match(state.audits[0].summary, /FCAL-04 · 000001/);
  assert.match(state.audits[1].summary, /FCAL-04 · NC-000001:.*NO CONFORME/);
});

test("voiding a no conforme names its NC folio in the audit log", async () => {
  state.entry = { id: "entry", voidedAt: null, formatCode: "FCAL-03", folio: 3, conforming: false, productName: "Limón" };
  assert.equal((await api.voidEntry({ id: "entry", reason: "Captura duplicada" })).ok, true);
  assert.match(state.audits[0].summary, /FCAL-03 · NC-000003/);
});

test("catalog permissions are saved and audited only when they change", async () => {
  assert.equal((await api.saveModuleAccess(input("view"))).ok, true);
  assert.deepEqual(state.audits.map(a => a.action), ["user.update_access"]);
  const catalogs = { canManageProducts: true, canManageSuppliers: false };
  assert.equal((await api.saveModuleAccess({ ...input("view"), catalogs })).ok, true);
  assert.equal(state.targetUser.canManageProducts, true);
  assert.equal(state.targetUser.canManageSuppliers, false);
  const row = state.audits.at(-1);
  assert.equal(row.action, "user.update_catalog_access");
  assert.deepEqual(row.before, noCatalogs);
  assert.deepEqual(row.after, catalogs);
});

test("an audit failure rolls back catalog permissions", async () => {
  state.failAudit = "user.update_catalog_access"; // the earlier module audit succeeds
  const written = state.targetUser;
  const catalogs = { canManageProducts: true, canManageSuppliers: true };
  assert.equal((await api.saveModuleAccess({ ...input("view"), catalogs })).ok, false);
  assert.deepEqual(written, { ...employee, ...catalogs }, "the catalog update ran before the audit failed");
  assert.deepEqual(state.targetUser, employee, "both flags were restored");
  assert.equal(state.audits.length, 0);
});

test("each catalog permission opens only its own catalog", async () => {
  const product = () => api.setProductActive({ id: "p1", active: false });
  const supplier = () => api.setSupplierActive({ id: "s1", active: false });
  const cases = [[false, false], [true, false], [false, true], [true, true]];
  for (const [canManageProducts, canManageSuppliers] of cases) {
    state.session = { user: { ...employee, canManageProducts, canManageSuppliers } };
    assert.equal((await product()).ok, canManageProducts);
    assert.equal((await supplier()).ok, canManageSuppliers);
    await assert.rejects(api.requireAdmin(), /Forbidden/);
  }
  assert.equal(state.writes, 4);
  assert.ok(state.audits.every(a => a.userId === "employee"));
  state.session = { user: admin };
  assert.equal((await product()).ok, true);
  assert.equal((await supplier()).ok, true);
});

test("product photo tokens require the products permission", async () => {
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_token";
  const request = () => new Request("http://localhost/api/blob/upload", { method: "POST", body: JSON.stringify({ pathname: "catalog/products/276.jpg", clientPayload: JSON.stringify({ kind: "product-photo" }) }) });
  state.session = { user: { ...employee, canManageSuppliers: true } };
  assert.equal((await api.uploadToken(request())).status, 400);
  state.session = { user: { ...employee, canManageProducts: true } };
  assert.equal((await api.uploadToken(request())).status, 200);
});
