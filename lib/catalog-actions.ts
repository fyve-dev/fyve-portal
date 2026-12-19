"use server";

import { head } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { failResult } from "./errors";
import { audit } from "./audit";
import { baseContentType, isOwnBlobUrl, PRODUCT_PHOTO_PREFIX, PRODUCT_PHOTO_TYPES } from "./blob";
import { pick, productSchema, SUPPLIER_FIELDS, supplierSchema } from "./catalog";
import { requireCatalog } from "./dal";
import type { ActionResult } from "./documents-actions";
import { prisma } from "./prisma";

function fail(e: unknown): { ok: false; error: string } {
  return failResult(e, "catalog");
}

function firstIssue(e: z.ZodError) {
  return e.issues[0]?.message ?? "Datos inválidos";
}

function revalidateCatalogs() {
  revalidatePath("/admin/productos");
  revalidatePath("/admin/proveedores", "layout");
  revalidatePath("/m/[module]", "layout"); // listas del formulario de entradas
}

// ───────────────────────── Productos ─────────────────────────

export async function createProduct(input: z.input<typeof productSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("products");
    const d = parsed.data;
    if (await prisma.product.findUnique({ where: { code: d.code } }))
      return { ok: false, error: `Ya existe un producto con el código ${d.code}` };
    const p = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({ data: d });
      await audit(
        { userId: user.id, action: "product.create", entity: "Product", entityId: p.id, summary: `Creó el producto ${d.code} ${d.name}`, after: d },
        tx,
      );
      return p;
    });
    revalidateCatalogs();
    return { ok: true, data: { id: p.id } };
  } catch (e) {
    return fail(e);
  }
}

const updateProductSchema = productSchema.extend({ id: z.string().min(1) });

export async function updateProduct(input: z.input<typeof updateProductSchema>): Promise<ActionResult> {
  const parsed = updateProductSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("products");
    const { id, ...d } = parsed.data;
    const before = await prisma.product.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Producto no encontrado" };
    if (d.code !== before.code && (await prisma.product.findUnique({ where: { code: d.code } })))
      return { ok: false, error: `Ya existe un producto con el código ${d.code}` };
    if (d.code === before.code && d.name === before.name) return { ok: true }; // sin cambios: nada que auditar
    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: d });
      await audit(
        {
          userId: user.id,
          action: "product.update",
          entity: "Product",
          entityId: id,
          summary: `Editó el producto ${before.code} ${before.name}`,
          before: { code: before.code, name: before.name },
          after: d,
        },
        tx,
      );
    });
    revalidateCatalogs();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const photoSchema = z.object({
  id: z.string().min(1),
  url: z.url().refine(isOwnBlobUrl, "Archivo inválido").nullable(),
});

/** Registra (o quita, con url = null) la foto de un producto ya subida a Blob. */
export async function setProductPhoto(input: z.input<typeof photoSchema>): Promise<ActionResult> {
  const parsed = photoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("products");
    const { id, url } = parsed.data;
    const before = await prisma.product.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Producto no encontrado" };

    let photo: { photoUrl: string | null; photoPathname: string | null } = { photoUrl: null, photoPathname: null };
    if (url) {
      let meta;
      try {
        meta = await head(url);
      } catch {
        return { ok: false, error: "No se encontró la foto subida. Intenta de nuevo." };
      }
      if (!meta.pathname.startsWith(PRODUCT_PHOTO_PREFIX)) return { ok: false, error: "Foto inválida" };
      if (!PRODUCT_PHOTO_TYPES.includes(baseContentType(meta.contentType))) return { ok: false, error: "Tipo de imagen no permitido" };
      photo = { photoUrl: meta.url, photoPathname: meta.pathname };
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: photo });
      await audit(
        {
          userId: user.id,
          action: url ? "product.photo" : "product.photo_remove",
          entity: "Product",
          entityId: id,
          summary: `${url ? "Cambió" : "Quitó"} la foto de ${before.code} ${before.name}`,
          before: { photoPathname: before.photoPathname },
          after: { photoPathname: photo.photoPathname },
        },
        tx,
      );
    });
    revalidateCatalogs();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const activeSchema = z.object({ id: z.string().min(1), active: z.boolean() });

/** "Eliminar" = archivar: deja de aparecer en los formularios, pero el historial lo conserva. */
export async function setProductActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("products");
    const { id, active } = parsed.data;
    const before = await prisma.product.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Producto no encontrado" };
    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: { active } });
      await audit(
        {
          userId: user.id,
          action: active ? "product.restore" : "product.archive",
          entity: "Product",
          entityId: id,
          summary: `${active ? "Restauró" : "Archivó"} el producto ${before.code} ${before.name}`,
          before: { active: before.active },
          after: { active },
        },
        tx,
      );
    });
    revalidateCatalogs();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── Proveedores ─────────────────────────

export async function createSupplier(input: z.input<typeof supplierSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("suppliers");
    const d = parsed.data;
    if (await prisma.supplier.findUnique({ where: { code: d.code } }))
      return { ok: false, error: `Ya existe un proveedor con el código ${d.code}` };
    const s = await prisma.$transaction(async (tx) => {
      const s = await tx.supplier.create({ data: d });
      await audit(
        { userId: user.id, action: "supplier.create", entity: "Supplier", entityId: s.id, summary: `Creó el proveedor ${d.code} ${d.name}`, after: d },
        tx,
      );
      return s;
    });
    revalidateCatalogs();
    return { ok: true, data: { id: s.id } };
  } catch (e) {
    return fail(e);
  }
}

const updateSupplierSchema = supplierSchema.extend({ id: z.string().min(1) });

export async function updateSupplier(input: z.input<typeof updateSupplierSchema>): Promise<ActionResult> {
  const parsed = updateSupplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("suppliers");
    const { id, ...d } = parsed.data;
    const before = await prisma.supplier.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Proveedor no encontrado" };
    if (d.code !== before.code && (await prisma.supplier.findUnique({ where: { code: d.code } })))
      return { ok: false, error: `Ya existe un proveedor con el código ${d.code}` };

    const prev = pick(before, SUPPLIER_FIELDS);
    // Omitir el campo no debe escribir un valor leído antes de otro guardado concurrente.
    // Solo un vacío explícito lo borra (validado como null).
    if (d.legalName === undefined) delete d.legalName;
    if (SUPPLIER_FIELDS.every((k) => d[k] === undefined || (prev[k] ?? null) === (d[k] ?? null))) return { ok: true }; // sin cambios
    await prisma.$transaction(async (tx) => {
      const saved = await tx.supplier.update({ where: { id }, data: d });
      await audit(
        {
          userId: user.id,
          action: "supplier.update",
          entity: "Supplier",
          entityId: id,
          summary: `Editó el proveedor ${before.code} ${before.name}`,
          before: prev,
          after: pick(saved, SUPPLIER_FIELDS),
        },
        tx,
      );
    });
    revalidateCatalogs();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setSupplierActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireCatalog("suppliers");
    const { id, active } = parsed.data;
    const before = await prisma.supplier.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Proveedor no encontrado" };
    await prisma.$transaction(async (tx) => {
      await tx.supplier.update({ where: { id }, data: { active } });
      await audit(
        {
          userId: user.id,
          action: active ? "supplier.restore" : "supplier.archive",
          entity: "Supplier",
          entityId: id,
          summary: `${active ? "Restauró" : "Archivó"} el proveedor ${before.code} ${before.name}`,
          before: { active: before.active },
          after: { active },
        },
        tx,
      );
    });
    revalidateCatalogs();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
