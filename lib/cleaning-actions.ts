"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { audit } from "./audit";
import {
  BACKDATE_DAYS,
  CLEANING_SLUG,
  cleaningItemSchema,
  cleaningLogSchema,
  DEPARTMENTS,
  findArea,
  formatCleaningFolio,
  FREQUENCIES,
  rowsMismatch,
  type CleaningItemInput,
  type CleaningLogInput,
  type DepartmentKey,
} from "./cleaning";
import { getModulePerms, requireUser, type CurrentUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { formatISODate, isoToDate, todayISO } from "./entries";
import { failResult, UserError } from "./errors";
import { moduleHasForm } from "./forms/registry";
import { addDays } from "./hygiene";
import { prisma } from "./prisma";
import { normalize } from "./utils";
import { z } from "./zod-es";

type Tx = Prisma.TransactionClient;

const fail = (e: unknown) => failResult(e, "cleaning");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";
const revalidate = () => revalidatePath("/m/[module]", "layout");

/** Módulo con el checklist de limpieza y permiso de llenar formularios en él. */
async function requireFormAccess(user: CurrentUser, moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true } });
  if (!mod || !moduleHasForm(mod.number, CLEANING_SLUG)) throw new UserError("Módulo inválido");
  const perms = await getModulePerms(user, mod.id);
  if (!perms?.canSubmitForms) throw new UserError("No tienes permiso para llenar este formulario.");
}

const lock = (tx: Tx, key: string) => tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${key}))`;
/**
 * La lista de un departamento no cambia mientras se guarda un registro (ni al revés).
 * Devuelve la hora de la base ya con el candado: `now()` es la del inicio de la transacción, anterior a la espera,
 * y la hoja del mes compara estas horas para saber qué lista estaba vigente en cada registro.
 */
async function lockItems(tx: Tx, department: DepartmentKey): Promise<Date> {
  await lock(tx, `cleaning:items:${department}`);
  const [{ at }] = await tx.$queryRaw<{ at: Date }[]>`SELECT clock_timestamp() AS "at"`;
  return at;
}

// ───────────────────────── Registro diario ─────────────────────────

export type CreatedCleaningLog = { id: string; folio: number; formatCode: string; notDone: number };
/** `stale`: la lista de actividades o de trabajadores cambió mientras se llenaba; hay que recargar los datos. */
export type CreateCleaningResult = { ok: true; data: CreatedCleaningLog } | { ok: false; error: string; existingId?: string; stale?: boolean };

class StaleError extends UserError {}

export async function createCleaningLog(input: CleaningLogInput): Promise<CreateCleaningResult> {
  const parsed = cleaningLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  const dept = DEPARTMENTS[d.department];
  try {
    const user = await requireUser();
    await requireFormAccess(user, d.moduleId);
    if (d.date < addDays(todayISO(), -BACKDATE_DAYS)) return { ok: false, error: `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días.` };
    const date = isoToDate(d.date);

    const result = await prisma.$transaction(async (tx) => {
      // Un registro vigente por departamento y día: el candado serializa capturas simultáneas.
      await lock(tx, `${dept.formatCode}:${d.date}`);
      const existing = await tx.cleaningLog.findFirst({ where: { department: d.department, date, voidedAt: null }, select: { id: true } });
      if (existing) return { existingId: existing.id } as const;

      const at = await lockItems(tx, d.department);
      const [items, workers] = await Promise.all([
        tx.cleaningItem.findMany({ where: { department: d.department, active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
        tx.worker.findMany({ where: { id: { in: d.workerIds }, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
      ]);
      const mismatch = rowsMismatch(items, d.rows);
      if (mismatch) throw new StaleError(`La lista de limpieza cambió. ${mismatch}`);
      if (workers.length !== d.workerIds.length) throw new StaleError("Uno de los trabajadores ya fue dado de baja. Revisa quién limpió.");

      // En el orden del papel: área y, dentro de ella, actividad.
      const byItem = new Map(d.rows.map((r) => [r.itemId, r]));
      const rows = dept.areas
        .flatMap((area) => items.filter((i) => i.areaKey === area.key && byItem.has(i.id)).map((item) => ({ area, item, answer: byItem.get(item.id)! })))
        .map(({ area, item, answer }, position) => ({
          itemId: item.id,
          areaKey: area.key,
          areaName: area.name,
          itemName: item.name,
          frequency: item.frequency,
          position,
          done: answer.done,
          observation: answer.done ? null : answer.observation,
          correctiveAction: answer.done ? null : answer.correctiveAction,
        }));
      const notDone = rows.filter((r) => !r.done);

      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${dept.formatCode}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;
      const log = await tx.cleaningLog.create({
        data: {
          formatCode: dept.formatCode,
          folio,
          department: d.department,
          date,
          conforming: notDone.length === 0,
          recordedById: user.id,
          createdAt: at,
          rows: { create: rows },
          workers: { create: workers.map((w) => ({ workerId: w.id, workerName: w.name })) },
        },
        select: { id: true },
      });
      await audit(
        {
          userId: user.id,
          at,
          action: "cleaning.create",
          entity: "CleaningLog",
          entityId: log.id,
          summary:
            `Registró la limpieza ${formatCleaningFolio(dept.formatCode, folio)} de ${dept.label} del ${formatISODate(d.date)}` +
            (notDone.length === 0 ? ", todo realizado" : ` — ${notDone.length} sin realizar`),
          after: {
            folio,
            department: dept.label,
            date: d.date,
            workers: workers.map((w) => w.name),
            rows: rows.map((r) => ({
              area: r.areaName,
              item: r.itemName,
              frequency: FREQUENCIES[r.frequency].label,
              done: r.done,
              ...(r.done ? {} : { observation: r.observation, correctiveAction: r.correctiveAction }),
            })),
          },
        },
        tx,
      );
      return { data: { id: log.id, folio, formatCode: dept.formatCode, notDone: notDone.length } } as const;
    });

    if ("existingId" in result)
      return { ok: false, error: `Ya existe la limpieza de ${dept.label} del ${formatISODate(d.date)}.`, existingId: result.existingId };
    revalidate();
    return { ok: true, data: result.data };
  } catch (e) {
    return { ...fail(e), stale: e instanceof StaleError };
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula un registro (no se borra): queda en el historial con motivo, fecha y quién lo anuló. */
export async function voidCleaningLog(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, reason } = parsed.data;
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    await prisma.$transaction(async (tx) => {
      const log = await tx.cleaningLog.findUnique({ where: { id }, select: { formatCode: true, folio: true } });
      if (!log) throw new UserError("Registro no encontrado");
      const { count } = await tx.cleaningLog.updateMany({
        where: { id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "cleaning.void",
          entity: "CleaningLog",
          entityId: id,
          summary: `Anuló la limpieza ${formatCleaningFolio(log.formatCode, log.folio)}: ${reason}`,
          before: { voidedAt: null },
          after: { voidReason: reason },
        },
        tx,
      );
    });
    revalidate();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────── Actividades (solo administradores) ─────────────────────────

async function requireItemAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) throw new UserError("Solo un administrador puede cambiar la lista de limpieza.");
  return user;
}

async function assertUniqueItem(tx: Tx, where: { department: DepartmentKey; areaKey: string }, name: string, exceptId?: string) {
  const active = await tx.cleaningItem.findMany({ where: { ...where, active: true }, select: { id: true, name: true } });
  const dup = active.find((i) => i.id !== exceptId && normalize(i.name) === normalize(name));
  if (dup) throw new UserError(`Ya está en esta área: ${dup.name}`);
}

const itemLabel = (i: { department: DepartmentKey; areaKey: string; name: string }) =>
  `${i.name} (${DEPARTMENTS[i.department].label}, ${findArea(i.department, i.areaKey)?.name ?? i.areaKey})`;

const saveItemSchema = z.object({ id: z.string().min(1).optional(), fields: cleaningItemSchema });

/** Alta (sin id) o edición (nombre y frecuencia) de una actividad. Los registros pasados conservan lo que decía. */
export async function saveCleaningItem(input: { id?: string; fields: CleaningItemInput }): Promise<ActionResult> {
  const parsed = saveItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, fields } = parsed.data;
  try {
    const user = await requireItemAdmin();
    await prisma.$transaction(async (tx) => {
      const at = await lockItems(tx, fields.department);
      const trackedSince = isoToDate(todayISO());
      if (!id) {
        await assertUniqueItem(tx, { department: fields.department, areaKey: fields.areaKey }, fields.name);
        const last = await tx.cleaningItem.aggregate({ where: { department: fields.department, areaKey: fields.areaKey }, _max: { position: true } });
        const item = await tx.cleaningItem.create({ data: { ...fields, position: (last._max.position ?? 0) + 1, trackedSince, createdById: user.id, createdAt: at } });
        await audit(
          { at, userId: user.id, action: "cleaning_item.create", entity: "CleaningItem", entityId: item.id, summary: `Agregó a limpieza: ${itemLabel(item)}`, after: fields },
          tx,
        );
        return;
      }
      const before = await tx.cleaningItem.findUnique({ where: { id } });
      // El área es fija: una actividad no se mueve de lugar.
      if (!before || before.department !== fields.department || before.areaKey !== fields.areaKey) throw new UserError("Actividad no encontrada");
      const { name, frequency } = fields;
      if (before.name === name && before.frequency === frequency) return;
      if (before.active) await assertUniqueItem(tx, { department: before.department, areaKey: before.areaKey }, name, id);
      await tx.cleaningItem.update({ where: { id }, data: { name, frequency, ...(frequency !== before.frequency ? { trackedSince } : {}) } });
      await audit(
        {
          userId: user.id,
          at,
          action: "cleaning_item.update",
          entity: "CleaningItem",
          entityId: id,
          summary: `Editó en limpieza: ${itemLabel({ ...before, name })}`,
          before: { name: before.name, frequency: before.frequency },
          after: { name, frequency },
        },
        tx,
      );
    });
    revalidate();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const activeSchema = z.object({ id: z.string().min(1), active: z.boolean() });

/** Quitar (dar de baja) o volver a poner una actividad. Nunca se borra. */
export async function setCleaningItemActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, active } = parsed.data;
  try {
    const user = await requireItemAdmin();
    await prisma.$transaction(async (tx) => {
      const found = await tx.cleaningItem.findUnique({ where: { id }, select: { department: true } });
      if (!found) throw new UserError("Actividad no encontrada");
      const at = await lockItems(tx, found.department);
      const item = await tx.cleaningItem.findUniqueOrThrow({ where: { id } }); // releída dentro del candado
      if (item.active === active) return;
      if (active) await assertUniqueItem(tx, { department: item.department, areaKey: item.areaKey }, item.name, id);
      await tx.cleaningItem.update({ where: { id }, data: { active, ...(active ? { trackedSince: isoToDate(todayISO()) } : {}) } });
      await audit(
        {
          userId: user.id,
          at,
          action: active ? "cleaning_item.restore" : "cleaning_item.archive",
          entity: "CleaningItem",
          entityId: id,
          summary: `${active ? "Reactivó" : "Quitó"} en limpieza: ${itemLabel(item)}`,
          before: { active: item.active },
          after: { active },
        },
        tx,
      );
    });
    revalidate();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
