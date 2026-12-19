/**
 * Importa los catálogos de productos y proveedores desde los Excel del cliente.
 *
 *   npm run db:import -- --products Codigos_de_productos_FYVE.xlsx --suppliers Cata_Prv_….xlsx [--dry-run]
 *   npm run db:import -- --chemicals "FCAL-25 Listado general….xlsx" [--dry-run]
 *
 * - Idempotente: hace upsert por código. Volver a correrlo actualiza los datos del Excel
 *   y no duplica nada.
 * - Nunca toca la foto de un producto, ni "active" de registros que ya existen
 *   (lo que el administrador archivó o restauró se respeta).
 * - Proveedores cuyo nombre dice "NO USAR" se crean archivados.
 * - Químicos (FCAL-25): se identifican por nombre y marca. Se crean en ml; al actualizar no cambia
 *   la unidad de medida. El inventario no se toca: empieza en 0.
 * - Las columnas de usuario/contraseña del ERP no se leen.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { audit } from "../lib/audit";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { CODE_RE, pick, SUPPLIER_FIELDS, productSchema, supplierSchema, type SupplierFields } from "../lib/catalog";
import { chemicalKey, chemicalSchema, type ChemicalFields } from "../lib/chemicals";
import { readFirstSheet } from "./xlsx-reader";

const { values: args } = parseArgs({
  options: {
    products: { type: "string" },
    suppliers: { type: "string" },
    chemicals: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});
const dryRun = args["dry-run"];

if (!args.products && !args.suppliers && !args.chemicals) {
  console.error("Uso: npm run db:import -- --products <xlsx> --suppliers <xlsx> --chemicals <xlsx> [--dry-run]");
  process.exit(1);
}


// ───────────────────────── Productos ─────────────────────────

async function readProducts(file: string) {
  const rows = await readFirstSheet(file);
  const headerIdx = rows.findIndex((r) => r.some((c) => c.toUpperCase() === "PRODUCTO") && r.some((c) => c.toUpperCase() === "CODIGO"));
  if (headerIdx < 0) throw new Error("Productos: no se encontró el encabezado PRODUCTO / CODIGO");
  const header = rows[headerIdx].map((c) => c.toUpperCase());
  const iName = header.indexOf("PRODUCTO");
  const iCode = header.indexOf("CODIGO");

  const out = new Map<string, { code: string; name: string }>();
  const skipped: string[] = [];
  for (const r of rows.slice(headerIdx + 1)) {
    const raw = { code: r[iCode] ?? "", name: r[iName] ?? "" };
    if (!raw.code && !raw.name) continue;
    const parsed = productSchema.safeParse(raw);
    if (!parsed.success) {
      skipped.push(`${raw.code || "?"} ${raw.name}: ${parsed.error.issues[0].message}`);
      continue;
    }
    if (out.has(parsed.data.code)) {
      skipped.push(`${raw.code} ${raw.name}: código repetido en el Excel`);
      continue;
    }
    out.set(parsed.data.code, parsed.data);
  }
  return { items: [...out.values()], skipped };
}

async function importProducts(file: string) {
  const { items, skipped } = await readProducts(file);
  const existing = new Map((await prisma.product.findMany({ select: { id: true, code: true, name: true } })).map((p) => [p.code, p]));

  const toCreate = items.filter((p) => !existing.has(p.code));
  const toUpdate = items.filter((p) => {
    const e = existing.get(p.code);
    return e && e.name !== p.name;
  });

  const byName = new Map<string, string[]>();
  for (const p of items) byName.set(p.name, [...(byName.get(p.name) ?? []), p.code]);
  const dupNames = [...byName].filter(([, codes]) => codes.length > 1);

  console.log(`\nProductos (${file})`);
  console.log(`  En el Excel: ${items.length} · nuevos: ${toCreate.length} · a actualizar: ${toUpdate.length}`);
  if (skipped.length) console.log(`  Omitidos (${skipped.length}):\n    ${skipped.join("\n    ")}`);
  if (dupNames.length)
    console.log(`  Nombres repetidos con distinto código (revisar en Administración → Productos):\n    ${dupNames.map(([n, c]) => `${n}: ${c.join(", ")}`).join("\n    ")}`);

  return { created: toCreate.length, updated: toUpdate.length, toCreate, toUpdate };
}

// ───────────────────────── Proveedores ─────────────────────────

/** Teléfonos del ERP: se descartan restos como "-8351" o "0707-". */
function phone(lada: string, ...nums: string[]) {
  const good = nums.map((n) => n.trim()).filter((n) => !n.startsWith("-") && n.replace(/\D/g, "").length >= 7);
  if (!good.length) return "";
  const prefix = /^\d{2,3}$/.test(lada) ? `(${lada}) ` : "";
  return good.map((n) => prefix + n).join(" / ");
}

async function readSuppliers(file: string) {
  const rows = await readFirstSheet(file);
  const header = rows[0]?.map((c) => c.toLowerCase());
  if (!header?.includes("cve_prov") || !header.includes("nom_prov"))
    throw new Error("Proveedores: se esperaba el encabezado del ERP (cve_prov, nom_prov, …)");
  const col = (r: string[], name: string) => {
    const i = header.indexOf(name);
    return i < 0 ? "" : (r[i] ?? "");
  };

  const out = new Map<string, SupplierFields & { inactive: boolean }>();
  const skipped: string[] = [];
  for (const r of rows.slice(1)) {
    const name = col(r, "nom_prov");
    const code = col(r, "cve_prov");
    if (!name && !code) continue;
    const cp = col(r, "cp_prov");
    const raw = {
      code,
      name,
      rfc: col(r, "rfc_prov"),
      curp: col(r, "curp_prov"),
      contactName: col(r, "contacto"),
      phone: phone(col(r, "lada"), col(r, "tel1_prov"), col(r, "tel2_prov"), col(r, "tel3_prov")),
      mobile: col(r, "movil_prov"),
      email: col(r, "email_prov"),
      street: col(r, "dir_prov"),
      extNumber: col(r, "ne_prov"),
      intNumber: col(r, "ni_prov"),
      neighborhood: col(r, "col_prov"),
      city: col(r, "cd_prov") || col(r, "delega_pro"),
      state: col(r, "edo_prov"),
      postalCode: /^\d{4,5}$/.test(cp) ? cp.padStart(5, "0") : cp,
      country: col(r, "pais_prov"),
      notes: col(r, "observa"),
    };
    let parsed = supplierSchema.safeParse(raw);
    if (!parsed.success && parsed.error.issues.some((i) => i.path[0] === "email")) {
      parsed = supplierSchema.safeParse({ ...raw, email: "" }); // correo mal escrito en el ERP: se omite
    }
    if (!parsed.success) {
      skipped.push(`${code || "?"} ${name}: ${parsed.error.issues[0].path.join(".")} – ${parsed.error.issues[0].message}`);
      continue;
    }
    if (out.has(parsed.data.code)) {
      skipped.push(`${code} ${name}: código repetido en el Excel`);
      continue;
    }
    out.set(parsed.data.code, { ...parsed.data, inactive: /NO\s*USAR/i.test(parsed.data.name) });
  }
  return { items: [...out.values()], skipped };
}

// El Excel actual no trae razón social: nunca sobrescribir legalName al actualizar.
const SUPPLIER_KEYS = [
  "name",
  "rfc",
  "curp",
  "contactName",
  "phone",
  "mobile",
  "email",
  "street",
  "extNumber",
  "intNumber",
  "neighborhood",
  "city",
  "state",
  "postalCode",
  "country",
  "notes",
] as const;

async function importSuppliers(file: string) {
  const { items, skipped } = await readSuppliers(file);
  const existing = new Map((await prisma.supplier.findMany()).map((s) => [s.code, s]));

  const toCreate = items.filter((s) => !existing.has(s.code));
  const toUpdate = items.filter((s) => {
    const e = existing.get(s.code);
    return e && SUPPLIER_KEYS.some((k) => (e[k] ?? null) !== (s[k] ?? null));
  });

  console.log(`\nProveedores (${file})`);
  console.log(`  En el Excel: ${items.length} · nuevos: ${toCreate.length} · a actualizar: ${toUpdate.length}`);
  const inactive = toCreate.filter((s) => s.inactive);
  if (inactive.length) console.log(`  Se crean archivados ("NO USAR"): ${inactive.map((s) => `${s.code} ${s.name}`).join(" · ")}`);
  if (skipped.length) console.log(`  Omitidos (${skipped.length}):\n    ${skipped.join("\n    ")}`);

  return { created: toCreate.length, updated: toUpdate.length, toCreate, toUpdate };
}

// ───────────────────────── Químicos ─────────────────────────

/** "CLORO BLANQUEADOR" → "Cloro blanqueador" (solo si todo viene en mayúsculas). */
const sentence = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\.\s+)(\p{L})/gu, (_, pre: string, c: string) => pre + c.toUpperCase()) : s);
const notNA = (s: string) => (/^n\s*\/?\s*a\.?$/i.test(s) ? "" : s);

async function readChemicals(file: string) {
  const rows = await readFirstSheet(file);
  const headerIdx = rows.findIndex((r) => r.some((c) => /^nombre comercial$/i.test(c)));
  if (headerIdx < 0) throw new Error("Químicos: no se encontró el encabezado «Nombre Comercial»");
  const header = rows[headerIdx].map((c) => c.toLowerCase());
  const col = (re: RegExp, nth = 0) => {
    const i = header.map((h, idx) => (re.test(h) ? idx : -1)).filter((x) => x >= 0)[nth];
    if (i === undefined) throw new Error(`Químicos: falta la columna ${re}`);
    return i;
  };
  const iName = col(/nombre comercial/);
  const iCodes = col(/indicaci/);
  // "Incompatibilidad" está en el renglón de grupos, arriba del encabezado.
  const iIncompat = (rows[headerIdx - 1] ?? []).findIndex((c) => /incompatib/i.test(c));
  if (iIncompat < 0) throw new Error("Químicos: falta la columna INCOMPATIBILIDAD");
  const at = { use: col(/uso previsto/), place: col(/lugar/), phys: col(/peligro f/), health: col(/para la salud/) };
  // Primero ficha técnica, luego hoja de seguridad.
  const yes = { ft: col(/existe/, 0), ftNew: col(/actualizada/, 0), sds: col(/existe/, 1), sdsNew: col(/actualizada/, 1) };

  const out = new Map<string, ChemicalFields>();
  const skipped: string[] = [];
  for (const r of rows.slice(headerIdx + 1)) {
    const full = r[iName] ?? "";
    if (!full) continue;
    const cut = full.lastIndexOf(" - ");
    const text = (i: number) => notNA(r[i] ?? "");
    const si = (i: number) => /^s[ií]$/i.test(r[i] ?? "");
    const parsed = chemicalSchema.safeParse({
      name: sentence(cut > 0 ? full.slice(0, cut) : full),
      brand: cut > 0 ? full.slice(cut + 3) : "",
      measure: "ML",
      intendedUse: sentence(text(at.use)),
      location: sentence(text(at.place)),
      physicalHazard: sentence(text(at.phys)),
      healthHazard: text(at.health),
      hazardCodes: text(iCodes),
      incompatibility: sentence(text(iIncompat)),
      hasDataSheet: si(yes.ft),
      dataSheetCurrent: si(yes.ftNew),
      hasSds: si(yes.sds),
      sdsCurrent: si(yes.sdsNew),
    });
    if (!parsed.success) {
      skipped.push(`${full}: ${parsed.error.issues[0].path.join(".")} – ${parsed.error.issues[0].message}`);
      continue;
    }
    const key = chemicalKey(parsed.data);
    if (out.has(key)) skipped.push(`${full}: repetido en el Excel`);
    else out.set(key, parsed.data);
  }
  return { items: [...out.values()], skipped };
}

async function importChemicals(file: string) {
  const { items, skipped } = await readChemicals(file);
  const existing = new Map((await prisma.chemical.findMany()).map((c) => [chemicalKey(c), c]));
  const toCreate = items.filter((c) => !existing.has(chemicalKey(c)));
  const toUpdate = items.flatMap((c) => {
    const e = existing.get(chemicalKey(c));
    if (!e) return [];
    const fields: Omit<ChemicalFields, "measure"> & { measure?: ChemicalFields["measure"] } = { ...c };
    delete fields.measure;
    const changed = (Object.keys(fields) as (keyof typeof fields)[]).some((k) => e[k] !== fields[k]);
    return changed ? [{ id: e.id, fields }] : [];
  });

  console.log(`\nQuímicos (${file})`);
  console.log(`  En el Excel: ${items.length} · nuevos: ${toCreate.length} · a actualizar: ${toUpdate.length}`);
  for (const c of toCreate) console.log(`    + ${c.name} (${c.brand ?? "sin marca"}) · ${c.hazardCodes ?? "sin indicación de peligro"}`);
  if (skipped.length) console.log(`  Omitidos (${skipped.length}):\n    ${skipped.join("\n    ")}`);
  return { toCreate, toUpdate };
}

// ───────────────────────── Main ─────────────────────────

async function main() {
  const products = args.products ? await importProducts(args.products) : null;
  const suppliers = args.suppliers ? await importSuppliers(args.suppliers) : null;
  const chemicals = args.chemicals ? await importChemicals(args.chemicals) : null;

  for (const c of [...(products?.toCreate ?? []), ...(suppliers?.toCreate ?? [])])
    if (!CODE_RE.test(c.code)) throw new Error(`Código inválido: ${c.code}`);

  if (dryRun) {
    console.log("\n--dry-run: no se escribió nada.");
    return;
  }

  await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      if (products) {
        await tx.product.createMany({ data: products.toCreate.map(({ code, name }) => ({ code, name })) });
        for (const p of products.toUpdate) await tx.product.update({ where: { code: p.code }, data: { name: p.name } });
      }
      if (suppliers) {
        await tx.supplier.createMany({
          data: suppliers.toCreate.map((s) => ({ ...pick(s, SUPPLIER_FIELDS), active: !s.inactive })),
        });
        for (const s of suppliers.toUpdate) await tx.supplier.update({ where: { code: s.code }, data: pick(s, SUPPLIER_KEYS) });
      }
      if (chemicals) {
        await tx.chemical.createMany({ data: chemicals.toCreate });
        for (const c of chemicals.toUpdate) await tx.chemical.update({ where: { id: c.id }, data: c.fields });
      }
      await audit(
        {
          userId: null,
          action: "catalog.import",
          entity: "Catalog",
          summary: "Importó catálogos desde Excel",
          after: {
            products: products ? { file: basename(args.products!), created: products.created, updated: products.updated } : null,
            suppliers: suppliers ? { file: basename(args.suppliers!), created: suppliers.created, updated: suppliers.updated } : null,
            chemicals: chemicals
              ? { file: basename(args.chemicals!), created: chemicals.toCreate.length, updated: chemicals.toUpdate.length }
              : null,
          },
        },
        tx,
      );
    },
    { timeout: 120_000 },
  );
  console.log("\n✔ Importación terminada.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
