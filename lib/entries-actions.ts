"use server";

import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { failResult, UserError } from "./errors";
import { audit } from "./audit";
import { getModulePerms, requireUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { buildLot, computeTotal, CHECK_KEYS, entrySchema, folioKey, formatFolio, formatQtyUnit, isoToDate, LINES, type EntryInput } from "./entries";
import { moduleHasForm } from "./forms/registry";
import { prisma } from "./prisma";

function fail(e: unknown): { ok: false; error: string } {
  return failResult(e, "entries");
}

async function loadModule(moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true, slug: true } });
  if (!mod || !moduleHasForm(mod.number, "entradas")) throw new UserError("Módulo inválido");
  return mod;
}

export type CreatedEntry = { id: string; folio: number; formatCode: string; lot: string; conforming: boolean };

export async function createEntry(input: EntryInput): Promise<ActionResult<CreatedEntry>> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const d = parsed.data;
  try {
    const user = await requireUser();
    const mod = await loadModule(d.moduleId);
    const perms = await getModulePerms(user, mod.id);
    if (!perms?.canSubmitForms) return { ok: false, error: "No tienes permiso para registrar entradas." };

    const [product, supplier] = await Promise.all([
      prisma.product.findUnique({ where: { id: d.productId }, select: { id: true, code: true, name: true, active: true } }),
      prisma.supplier.findUnique({ where: { id: d.supplierId }, select: { id: true, code: true, name: true, active: true } }),
    ]);
    if (!product?.active) return { ok: false, error: "El producto ya no está disponible. Elige otro." };
    if (!supplier?.active) return { ok: false, error: "El proveedor ya no está disponible. Elige otro." };

    // Total, lote y conformidad se calculan aquí; no se confía en lo que mande el navegador.
    const total = computeTotal(d.quantity, d.unitPrice);
    const lot = buildLot(d.date, product.code);
    const conforming = CHECK_KEYS.every((k) => d[k]);
    const formatCode = LINES[d.line].formatCode;
    const counterKey = folioKey(formatCode, conforming);

    const entry = await prisma.$transaction(async (tx) => {
      // Contador atómico: INSERT … ON CONFLICT evita folios repetidos con capturas simultáneas.
      // Conformes y No conformes tienen consecutivos separados (las no conformes no entran al almacén).
      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${counterKey}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;

      const entry = await tx.stockEntry.create({
        data: {
          line: d.line,
          formatCode,
          folio,
          date: isoToDate(d.date),
          docType: d.docType,
          docNumber: d.docNumber,
          productId: product.id,
          productCode: product.code,
          productName: product.name,
          supplierId: supplier.id,
          supplierCode: supplier.code,
          supplierName: supplier.name,
          quantity: d.quantity,
          unit: d.unit,
          unitPrice: d.unitPrice,
          total: total.toFixed(2),
          lot,
          transportNoPests: d.transportNoPests,
          transportClean: d.transportClean,
          productNoPests: d.productNoPests,
          productClean: d.productClean,
          productTemperature: d.productTemperature,
          productOdorColor: d.productOdorColor,
          conforming,
          observations: d.observations,
          receivedById: user.id,
        },
      });
      await audit(
        {
          userId: user.id,
          action: "entry.create",
          entity: "StockEntry",
          entityId: entry.id,
          summary: `Registró la entrada ${formatFolio(formatCode, folio, conforming)}: ${formatQtyUnit(d.quantity, d.unit)} de ${product.name} (lote ${lot})${conforming ? "" : " — NO CONFORME"}`,
          after: {
            formatCode,
            folio,
            date: d.date,
            docType: d.docType,
            docNumber: d.docNumber,
            product: `${product.code} ${product.name}`,
            supplier: `${supplier.code} ${supplier.name}`,
            quantity: d.quantity,
            unit: d.unit,
            unitPrice: d.unitPrice,
            total: total.toFixed(2),
            lot,
            conforming,
            observations: d.observations,
          },
        },
        tx,
      );
      return entry;
    });

    revalidatePath(`/m/${mod.slug}`, "layout");
    return { ok: true, data: { id: entry.id, folio: entry.folio, formatCode, lot, conforming } };
  } catch (e) {
    return fail(e);
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula una entrada (no se borra): queda en el historial con motivo, fecha y quién la anuló. */
export async function voidEntry(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    const entry = await prisma.stockEntry.findUnique({ where: { id: parsed.data.id } });
    if (!entry) return { ok: false, error: "Registro no encontrado" };
    const mod = await prisma.module.findFirst({ where: { number: "05" }, select: { id: true, slug: true } });
    if (!mod) return { ok: false, error: "Módulo no encontrado" };
    if (entry.voidedAt) return { ok: false, error: "Este registro ya está anulado." };

    await prisma.$transaction(async (tx) => {
      // updateMany con voidedAt: null evita anular dos veces en paralelo.
      const { count } = await tx.stockEntry.updateMany({
        where: { id: entry.id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: parsed.data.reason },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "entry.void",
          entity: "StockEntry",
          entityId: entry.id,
          summary: `Anuló la entrada ${formatFolio(entry.formatCode, entry.folio, entry.conforming)} (${entry.productName}): ${parsed.data.reason}`,
          before: { voidedAt: null },
          after: { voidReason: parsed.data.reason },
        },
        tx,
      );
    });
    revalidatePath(`/m/${mod.slug}`, "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
