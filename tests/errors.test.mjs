import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { build } from "esbuild";

// Bundle the real helpers (server + client) and check every message is readable Spanish.
const out = await build({
  stdin: {
    contents: `
      export * from "./lib/errors";
      export { ShownError, clientErrorMessage } from "./lib/client-errors";
      export { productSchema } from "./lib/catalog";
      export { z } from "./lib/zod-es";
    `,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  external: ["@prisma/client"],
  alias: { "@": process.cwd() },
  logLevel: "silent",
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const { userMessage, UserError, GENERIC_ERROR, ShownError, clientErrorMessage, z } = mod.exports;
const { Prisma } = createRequire(import.meta.url)("@prisma/client");

const quiet = (fn) => { const e = console.error; console.error = () => {}; try { return fn(); } finally { console.error = e; } };

test("server: only UserError messages pass through", () => {
  assert.equal(userMessage(new UserError("Módulo inválido")), "Módulo inválido");
  assert.equal(quiet(() => userMessage(new Error("connect ECONNREFUSED 10.0.0.1:5432"))), GENERIC_ERROR);
});

test("server: Next auth errors become Spanish", () => {
  assert.match(userMessage(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" })), /sesión terminó/);
  assert.match(userMessage(Object.assign(new Error("x"), { digest: "NEXT_HTTP_ERROR_FALLBACK;403" })), /permiso/);
});

test("server: Prisma errors are translated", () => {
  const p2002 = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "6" });
  assert.equal(quiet(() => userMessage(p2002)), "Ya existe un registro con esos datos.");
  const p1001 = new Prisma.PrismaClientKnownRequestError("Can't reach database", { code: "P1001", clientVersion: "6" });
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    assert.match(userMessage(p1001, "entries"), /base de datos/);
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1, "translated database errors must still be logged");
  assert.equal(logged[0][0], "[entries]");
  assert.equal(logged[0][1], p1001);
});

test("zod: default messages are Spanish", () => {
  const s = z.object({ a: z.string().min(1), b: z.number().max(10), c: z.enum(["x", "y"]) });
  const r = s.safeParse({ a: "", b: 11, c: "z" });
  const msgs = r.error.issues.map((i) => i.message);
  assert.deepEqual(msgs, ["Este dato es obligatorio.", "El valor debe ser como máximo 10.", "Elige una opción válida."]);
  assert.equal(z.object({ a: z.string() }).safeParse({}).error.issues[0].message, "Este dato es obligatorio.");
  // Custom schema messages still win.
  assert.equal(z.string().min(2, "Escribe el nombre").safeParse("a").error.issues[0].message, "Escribe el nombre");
});

test("client: SDK and network errors become Spanish", () => {
  assert.equal(clientErrorMessage(new ShownError("Falta el título")), "Falta el título");
  assert.match(clientErrorMessage(new Error("Vercel Blob: Failed to  retrieve the client token")), /autorizar la subida/);
  assert.match(clientErrorMessage(new TypeError("Load failed")), /conexión/);
  assert.match(clientErrorMessage(new TypeError("Failed to fetch")), /conexión/);
  assert.match(clientErrorMessage(new Error("An unexpected response was received from the server.")), /Recarga/);
  assert.match(quiet(() => clientErrorMessage(new Error("Cannot read properties of undefined"))), /Algo salió mal/);
});
