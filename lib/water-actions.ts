"use server";

import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { failResult, UserError } from "./errors";
import { audit } from "./audit";
import { getModulePerms, requireUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { formatISODate, isoToDate, todayISO } from "./entries";
import { moduleHasForm } from "./forms/registry";
import { addDays } from "./hygiene";
import { prisma } from "./prisma";
import {
  BACKDATE_DAYS,
  CHLORINE_LIMITS,
  chlorineOk,
  formatPpm,
  formatWaterFolio,
  PH_LIMITS,
  phOk,
  WATER_FORMAT,
  WATER_INSTRUMENT,
  WATER_SLUG,
  waterSchema,
  type WaterInput,
} from "./water";

const fail = (e: unknown) => failResult(e, "water");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";

export type CreatedWaterCheck = { id: string; folio: number; conforming: boolean };
export type CreateWaterResult = { ok: true; data: CreatedWaterCheck } | { ok: false; error: string; existingId?: string };

export async function createWaterCheck(input: WaterInput): Promise<CreateWaterResult> {
  const parsed = waterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  try {
    const user = await requireUser();
    const mod = await prisma.module.findUnique({ where: { id: d.moduleId }, select: { id: true, number: true, slug: true } });
    if (!mod || !moduleHasForm(mod.number, WATER_SLUG)) return { ok: false, error: "Módulo inválido" };
    const perms = await getModulePerms(user, mod.id);
    if (!perms?.canSubmitForms) return { ok: false, error: "No tienes permiso para llenar este formulario." };
    if (d.date < addDays(todayISO(), -BACKDATE_DAYS))
      return { ok: false, error: `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días.` };

    // Conformidad calculada aquí; no se confía en lo que mande el navegador.
    const okCl = chlorineOk(d.chlorinePpm);
    const okPh = phOk(d.ph);
    const conforming = okCl && okPh;
    const date = isoToDate(d.date);
    const observation = conforming ? null : d.observation;
    const correctiveAction = conforming ? null : d.correctiveAction;

    const created = await prisma.$transaction(async (tx) => {
      // Un registro vigente por día: el candado serializa capturas simultáneas.
      await tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${`${WATER_FORMAT}:${d.date}`}))`;
      const existing = await tx.waterCheck.findFirst({ where: { date, voidedAt: null }, select: { id: true } });
      if (existing) return { existingId: existing.id } as const;

      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${WATER_FORMAT}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;

      const check = await tx.waterCheck.create({
        data: {
          formatCode: WATER_FORMAT,
          folio,
          date,
          instrument: WATER_INSTRUMENT,
          chlorinePpm: d.chlorinePpm,
          chlorineMin: CHLORINE_LIMITS.min,
          chlorineMax: CHLORINE_LIMITS.max,
          chlorineOk: okCl,
          ph: d.ph,
          phMin: PH_LIMITS.min,
          phMax: PH_LIMITS.max,
          phOk: okPh,
          conforming,
          observation,
          correctiveAction,
          recordedById: user.id,
        },
        select: { id: true },
      });
      await audit(
        {
          userId: user.id,
          action: "water.create",
          entity: "WaterCheck",
          entityId: check.id,
          summary:
            `Registró el cloro y pH ${formatWaterFolio(folio)} del ${formatISODate(d.date)}: ${formatPpm(d.chlorinePpm)}, pH ${d.ph}` +
            (conforming ? ", en rango" : " — fuera de rango"),
          after: {
            folio,
            date: d.date,
            chlorinePpm: d.chlorinePpm,
            chlorineOk: okCl,
            ph: d.ph,
            phOk: okPh,
            conforming,
            ...(conforming ? {} : { observation, correctiveAction }),
          },
        },
        tx,
      );
      return { id: check.id, folio } as const;
    });

    if ("existingId" in created)
      return { ok: false, error: `Ya existe la revisión del ${formatISODate(d.date)}.`, existingId: created.existingId };
    revalidatePath(`/m/${mod.slug}`, "layout");
    return { ok: true, data: { ...created, conforming } };
  } catch (e) {
    return fail(e);
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula una revisión (no se borra): queda en el historial con motivo, fecha y quién la anuló. */
export async function voidWaterCheck(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, reason } = parsed.data;
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    await prisma.$transaction(async (tx) => {
      const check = await tx.waterCheck.findUnique({ where: { id }, select: { folio: true } });
      if (!check) throw new UserError("Registro no encontrado");
      const { count } = await tx.waterCheck.updateMany({
        where: { id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "water.void",
          entity: "WaterCheck",
          entityId: id,
          summary: `Anuló el cloro y pH ${formatWaterFolio(check.folio)}: ${reason}`,
          before: { voidedAt: null },
          after: { voidReason: reason },
        },
        tx,
      );
    });
    revalidatePath("/m/[module]", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
