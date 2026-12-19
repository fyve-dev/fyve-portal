"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { audit } from "./audit";
import { getModulePerms, requireUser, type CurrentUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { formatISODate, isoToDate, todayISO } from "./entries";
import {
  BACKDATE_DAYS,
  EQUIPMENT_FORMAT,
  EQUIPMENT_SLUG,
  equipmentItemSchema,
  equipmentLogSchema,
  formatEquipmentFolio,
  rowsMismatch,
  type EquipmentItemInput,
  type EquipmentLogInput,
} from "./equipment";
import { failResult, UserError } from "./errors";
import { moduleHasForm } from "./forms/registry";
import { FREQUENCIES } from "./frequency";
import { addDays } from "./hygiene";
import { prisma } from "./prisma";
import { normalize } from "./utils";
import { z } from "./zod-es";

type Tx = Prisma.TransactionClient;

const fail = (e: unknown) => failResult(e, "equipment");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";
const revalidate = () => revalidatePath("/m/[module]", "layout");

/** Módulo con la inspección de equipos y permiso de llenar formularios en él. */
async function requireFormAccess(user: CurrentUser, moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true } });
  if (!mod || !moduleHasForm(mod.number, EQUIPMENT_SLUG)) throw new UserError("Módulo inválido");
  const perms = await getModulePerms(user, mod.id);
  if (!perms?.canSubmitForms) throw new UserError("No tienes permiso para llenar este formulario.");
}

const lock = (tx: Tx, key: string) => tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${key}))`;
/**
 * La lista de equipos no cambia mientras se guarda un registro (ni al revés).
 * Devuelve la hora de la base ya con el candado (no `now()`, que es la del inicio de la transacción):
 * la hoja del mes compara estas horas para saber qué lista estaba vigente en cada registro.
 */
async function lockItems(tx: Tx): Promise<Date> {
  await lock(tx, "equipment:items");
  const [{ at }] = await tx.$queryRaw<{ at: Date }[]>`SELECT clock_timestamp() AS "at"`;
  return at;
}

// ───────────────────────── Registro diario ─────────────────────────

export type CreatedEquipmentLog = { id: string; folio: number; failures: number };
/** `stale`: la lista de equipos cambió mientras se llenaba; hay que recargar los datos. */
export type CreateEquipmentResult = { ok: true; data: CreatedEquipmentLog } | { ok: false; error: string; existingId?: string; stale?: boolean };

class StaleError extends UserError {}

export async function createEquipmentLog(input: EquipmentLogInput): Promise<CreateEquipmentResult> {
  const parsed = equipmentLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, d.moduleId);
    if (d.date < addDays(todayISO(), -BACKDATE_DAYS)) return { ok: false, error: `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días.` };
    const date = isoToDate(d.date);

    const result = await prisma.$transaction(async (tx) => {
      // Un registro vigente por día: el candado serializa capturas simultáneas.
      await lock(tx, `${EQUIPMENT_FORMAT}:${d.date}`);
      const existing = await tx.equipmentLog.findFirst({ where: { date, voidedAt: null }, select: { id: true } });
      if (existing) return { existingId: existing.id } as const;

      const at = await lockItems(tx);
      const items = await tx.equipmentItem.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
      const mismatch = rowsMismatch(items, d.rows);
      if (mismatch) throw new StaleError(`La lista de equipos cambió. ${mismatch}`);

      const byItem = new Map(d.rows.map((r) => [r.itemId, r]));
      const rows = items
        .filter((i) => byItem.has(i.id))
        .map((item, position) => {
          const answer = byItem.get(item.id)!;
          return {
            itemId: item.id,
            itemName: item.name,
            frequency: item.frequency,
            position,
            ok: answer.ok,
            observation: answer.ok ? null : answer.observation,
            correctiveAction: answer.ok ? null : answer.correctiveAction,
          };
        });
      const failures = rows.filter((r) => !r.ok).length;

      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${EQUIPMENT_FORMAT}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;
      const log = await tx.equipmentLog.create({
        data: { formatCode: EQUIPMENT_FORMAT, folio, date, conforming: failures === 0, recordedById: user.id, createdAt: at, rows: { create: rows } },
        select: { id: true },
      });
      await audit(
        {
          userId: user.id,
          at,
          action: "equipment.create",
          entity: "EquipmentLog",
          entityId: log.id,
          summary:
            `Registró la inspección de equipos ${formatEquipmentFolio(folio)} del ${formatISODate(d.date)}` +
            (failures === 0 ? ", todo funciona bien" : ` — ${failures} con falla`),
          after: {
            folio,
            date: d.date,
            rows: rows.map((r) => ({
              item: r.itemName,
              frequency: FREQUENCIES[r.frequency].label,
              ok: r.ok,
              ...(r.ok ? {} : { observation: r.observation, correctiveAction: r.correctiveAction }),
            })),
          },
        },
        tx,
      );
      return { data: { id: log.id, folio, failures } } as const;
    });

    if ("existingId" in result) return { ok: false, error: `Ya existe la inspección del ${formatISODate(d.date)}.`, existingId: result.existingId };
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
export async function voidEquipmentLog(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, reason } = parsed.data;
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    await prisma.$transaction(async (tx) => {
      const log = await tx.equipmentLog.findUnique({ where: { id }, select: { folio: true } });
      if (!log) throw new UserError("Registro no encontrado");
      const { count } = await tx.equipmentLog.updateMany({ where: { id, voidedAt: null }, data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason } });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "equipment.void",
          entity: "EquipmentLog",
          entityId: id,
          summary: `Anuló la inspección de equipos ${formatEquipmentFolio(log.folio)}: ${reason}`,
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

// ───────────────────────── Lista de equipos (solo administradores) ─────────────────────────

async function requireItemAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) throw new UserError("Solo un administrador puede cambiar la lista de equipos.");
  return user;
}

async function assertUniqueItem(tx: Tx, name: string, exceptId?: string) {
  const active = await tx.equipmentItem.findMany({ where: { active: true }, select: { id: true, name: true } });
  const dup = active.find((i) => i.id !== exceptId && normalize(i.name) === normalize(name));
  if (dup) throw new UserError(`Ya está en la lista: ${dup.name}`);
}

const saveItemSchema = z.object({ id: z.string().min(1).optional(), fields: equipmentItemSchema });

/** Alta (sin id) o edición de un equipo. Los registros pasados conservan lo que decía. */
export async function saveEquipmentItem(input: { id?: string; fields: EquipmentItemInput }): Promise<ActionResult> {
  const parsed = saveItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, fields } = parsed.data;
  const { name, frequency } = fields;
  try {
    const user = await requireItemAdmin();
    await prisma.$transaction(async (tx) => {
      const at = await lockItems(tx);
      const trackedSince = isoToDate(todayISO());
      if (!id) {
        await assertUniqueItem(tx, name);
        const last = await tx.equipmentItem.aggregate({ _max: { position: true } });
        const item = await tx.equipmentItem.create({ data: { name, frequency, position: (last._max.position ?? 0) + 1, trackedSince, createdById: user.id, createdAt: at } });
        await audit({ at, userId: user.id, action: "equipment_item.create", entity: "EquipmentItem", entityId: item.id, summary: `Agregó a la inspección de equipos: ${name}`, after: fields }, tx);
        return;
      }
      const before = await tx.equipmentItem.findUnique({ where: { id } });
      if (!before) throw new UserError("Equipo no encontrado");
      if (before.name === name && before.frequency === frequency) return;
      if (before.active) await assertUniqueItem(tx, name, id);
      await tx.equipmentItem.update({ where: { id }, data: { name, frequency, ...(frequency !== before.frequency ? { trackedSince } : {}) } });
      await audit(
        {
          userId: user.id,
          at,
          action: "equipment_item.update",
          entity: "EquipmentItem",
          entityId: id,
          summary: `Editó en la inspección de equipos: ${name}`,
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

/** Quitar (dar de baja) o volver a poner un equipo. Nunca se borra. */
export async function setEquipmentItemActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, active } = parsed.data;
  try {
    const user = await requireItemAdmin();
    await prisma.$transaction(async (tx) => {
      const at = await lockItems(tx);
      const item = await tx.equipmentItem.findUnique({ where: { id } });
      if (!item) throw new UserError("Equipo no encontrado");
      if (item.active === active) return;
      if (active) await assertUniqueItem(tx, item.name, id);
      await tx.equipmentItem.update({ where: { id }, data: { active, ...(active ? { trackedSince: isoToDate(todayISO()) } : {}) } });
      await audit(
        {
          userId: user.id,
          at,
          action: active ? "equipment_item.restore" : "equipment_item.archive",
          entity: "EquipmentItem",
          entityId: id,
          summary: `${active ? "Reactivó" : "Quitó"} en la inspección de equipos: ${item.name}`,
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
