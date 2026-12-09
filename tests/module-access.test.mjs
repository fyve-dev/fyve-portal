import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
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
  user: { findUnique: async () => state.targetUser },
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
  stockEntry: {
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
    if (state.failAudit) throw new Error("Audit failed");
    state.audits.push(structuredClone(data));
  } },
  $transaction: async (fn) => {
    const before = structuredClone({ records: state.records, entry: state.entry, document: state.document, audits: state.audits });
    state.inTransaction = true;
    try { return await fn(state.prisma); }
    catch (error) { Object.assign(state, before); throw error; }
    finally { state.inTransaction = false; }
  },
};
const result = await build({
  stdin: {
    contents: 'export * from "./lib/module-access"; export * from "./lib/dal"; export * from "./lib/users-actions"; export * from "./lib/entries-actions"; export { updateDocument } from "./lib/documents-actions"; export { POST as uploadToken } from "./app/api/blob/upload/route";',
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
const employee = { id: "employee", name: "Employee", role: "employee", username: "employee" };
const record = (changes = {}) => ({ moduleId: "m1", canView: true, canUploadDocs: false, canSubmitForms: false, canSignAsInspector: true, canApprove: true, ...changes });
const permissions = mode => ({ canView: mode !== "none", canUploadDocs: ["documents", "both"].includes(mode), canSubmitForms: ["forms", "both"].includes(mode) });
const input = mode => ({ userId: "employee", rows: [{ moduleId: "m1", ...permissions(mode) }, { moduleId: "m2", ...permissions("none") }] });

beforeEach(() => Object.assign(state, {
  session: { user: admin }, targetUser: employee,
  modules: [{ id: "m1", number: "05", slug: "05-almacen" }, { id: "m2", number: "01", slug: "01-control" }],
  document: { id: "doc", moduleId: "m1", code: "DOC", title: "Antes", description: null, type: "MANUAL", status: "VIGENTE" },
  records: [record()], entry: { id: "entry", voidedAt: null, formatCode: "FCAL-04", folio: 1, productName: "Limón" },
  audits: [], invalidations: [], writes: 0, inTransaction: false, failAudit: false,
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
    { userId: "employee", rows: [{ moduleId: "m1", level: "forms" }] }, { ...input("forms"), canApprove: true },
    { userId: "employee", rows: [{ moduleId: "m1", canView: true }] },
    { userId: "employee", rows: [{ moduleId: "m1", ...permissions("view") }] },
    { userId: "employee", rows: [{ moduleId: "m1", ...permissions("view") }, { moduleId: "m1", ...permissions("forms") }] },
    { userId: "employee", rows: [{ moduleId: "m1", ...permissions("view") }, { moduleId: "unknown", ...permissions("forms") }] },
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
  const request = () => new Request("http://localhost/api/blob/upload", { method: "POST", body: JSON.stringify({ pathname: "docs/05/test.pdf", clientPayload: JSON.stringify({ moduleId: "m1" }) }) });
  assert.equal((await api.uploadToken(request())).status, 400);
  state.records = [record({ canSubmitForms: true })];
  assert.equal((await api.uploadToken(request())).status, 400);
  state.records = [record({ canUploadDocs: true })];
  assert.equal((await api.uploadToken(request())).status, 200);
  state.records = [record({ canView: false, canSubmitForms: true })];
  assert.equal((await api.uploadToken(request())).status, 400);
});


test("server enables viewing for either write permission without granting the other", async () => {
  for (const key of ["canSubmitForms", "canUploadDocs"]) {
    const value = input("none");
    value.rows[0][key] = true;
    assert.equal((await api.saveModuleAccess(value)).ok, true);
    assert.deepEqual(api.modulePermissions(state.records[0]), { ...permissions("view"), [key]: true });
  }
});
