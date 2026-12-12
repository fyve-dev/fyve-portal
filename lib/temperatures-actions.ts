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
import {
  BACKDATE_DAYS,
  COLD_UNITS,
  formatTemp,
  formatTempFolio,
  limitsOf,
  readingConforms,
  SLOTS,
  TEMP_FORMAT,
  TEMP_SLUG,
  tempLogSchema,
  type Slot,
  type TempLogInput,
} from "./temperatures";
import { prisma } from "./prisma";

function fail(e: unknown): { ok: false; error: string } {
  return failResult(e, "temperatures");
}

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";

export type CreatedTempLog = {
  id: string;
  folio: number;
  conforming: boolean;
  deviations: number;
};
export type CreateTempLogResult = { ok: true; data: CreatedTempLog } | { ok: false; error: string; existingId?: string };

export async function createTempLog(input: TempLogInput): Promise<CreateTempLogResult> {
  const parsed = tempLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  const slot = d.slot as Slot;
  try {
    const user = await requireUser();
    const mod = await prisma.module.findUnique({
      where: { id: d.moduleId },
      select: { id: true, number: true, slug: true },
    });
    if (!mod || !moduleHasForm(mod.number, TEMP_SLUG)) return { ok: false, error: "Módulo inválido" };
    const perms = await getModulePerms(user, mod.id);
    if (!perms?.canSubmitForms)
      return {
        ok: false,
        error: "No tienes permiso para llenar este formulario.",
      };
    if (d.date < addDays(todayISO(), -BACKDATE_DAYS))
      return {
        ok: false,
        error: `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días.`,
      };

    // Conformidad calculada aquí, en el orden del papel; no se confía en lo que mande el navegador.
    const byKey = new Map(d.readings.map((r) => [r.unitKey, r]));
    const readings = COLD_UNITS.map((u) => {
      const r = byKey.get(u.key)!;
      const conforming = readingConforms(r);
      const lim = limitsOf(u);
      return {
        unitKey: u.key,
        unitName: u.name,
        minC: lim.min,
        maxC: lim.max,
        tempC: r.outOfService ? null : r.tempC,
        outOfService: r.outOfService,
        conforming,
        observation: conforming ? null : r.observation,
        correctiveAction: conforming ? null : r.correctiveAction,
      };
    });
    const deviations = readings.filter((r) => !r.conforming);
    const conforming = deviations.length === 0;
    const date = isoToDate(d.date);
    const when = `${formatISODate(d.date)} ${SLOTS[slot]}`;

    const created = await prisma.$transaction(async (tx) => {
      // Una ronda vigente por día y horario: el candado serializa capturas simultáneas.
      await tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${`${TEMP_FORMAT}:${d.date}:${slot}`}))`;
      const existing = await tx.tempLog.findFirst({
        where: { date, slot, voidedAt: null },
        select: { id: true },
      });
      if (existing) return { existingId: existing.id } as const;

      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${TEMP_FORMAT}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;

      const log = await tx.tempLog.create({
        data: {
          formatCode: TEMP_FORMAT,
          folio,
          date,
          slot,
          conforming,
          recordedById: user.id,
          readings: { create: readings },
        },
      });
      await audit(
        {
          userId: user.id,
          action: "templog.create",
          entity: "TempLog",
          entityId: log.id,
          summary:
            `Registró las temperaturas ${formatTempFolio(folio)} del ${when}` +
            (conforming ? ", todas en rango" : ` — ${deviations.length} ${deviations.length === 1 ? "desviación" : "desviaciones"}`),
          after: {
            folio,
            date: d.date,
            slot,
            conforming,
            readings: readings.map((r) => ({
              unit: r.unitName,
              temp: r.outOfService ? "Fuera de servicio" : formatTemp(r.tempC!),
              conforming: r.conforming,
              ...(r.conforming
                ? {}
                : {
                    observation: r.observation,
                    correctiveAction: r.correctiveAction,
                  }),
            })),
          },
        },
        tx,
      );
      return { log } as const;
    });

    if ("existingId" in created)
      return {
        ok: false,
        error: `Ya existe la ronda de las ${SLOTS[slot]} del ${formatISODate(d.date)}.`,
        existingId: created.existingId,
      };

    revalidatePath(`/m/${mod.slug}`, "layout");
    return {
      ok: true,
      data: {
        id: created.log.id,
        folio: created.log.folio,
        conforming,
        deviations: deviations.length,
      },
    };
  } catch (e) {
    return fail(e);
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula una ronda (no se borra): queda en el historial con motivo, fecha y quién la anuló. */
export async function voidTempLog(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireUser();
    if (!user.isAdmin)
      return {
        ok: false,
        error: "Solo un administrador puede anular registros.",
      };
    const log = await prisma.tempLog.findUnique({
      where: { id: parsed.data.id },
    });
    if (!log) return { ok: false, error: "Registro no encontrado" };
    if (log.voidedAt) return { ok: false, error: "Este registro ya está anulado." };

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.tempLog.updateMany({
        where: { id: log.id, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedById: user.id,
          voidReason: parsed.data.reason,
        },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "templog.void",
          entity: "TempLog",
          entityId: log.id,
          summary: `Anuló las temperaturas ${formatTempFolio(log.folio)}: ${parsed.data.reason}`,
          before: { voidedAt: null },
          after: { voidReason: parsed.data.reason },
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
