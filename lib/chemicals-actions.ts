"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { audit } from "./audit";
import {
  adjustSchema,
  areaNameSchema,
  availableAt,
  CHEM_FORMAT,
  CHEM_SLUG,
  chemicalKey,
  chemicalSchema,
  dayOf,
  formatAmount,
  formatChemFolio,
  MOVEMENT_FIELDS,
  MOVEMENT_TYPES,
  movementSchema,
  resolveOccurredAt,
  runningBalances,
  startOfMinute,
  timeOf,
  type BalanceMovement,
  type ChemicalInput,
  type MovementField,
  type MovementInput,
} from "./chemicals";
import { getModulePerms, requireUser, type CurrentUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { failResult, UserError } from "./errors";
import { moduleHasForm } from "./forms/registry";
import { prisma } from "./prisma";
import { normalize } from "./utils";
import { z } from "./zod-es";

type Tx = Prisma.TransactionClient;

const fail = (e: unknown) => failResult(e, "chemicals");
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";
const revalidate = () => revalidatePath("/m/[module]", "layout");

/** Módulo con el formulario FCAL-27 y permiso de llenar formularios en él. */
async function requireFormAccess(user: CurrentUser, moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true } });
  if (!mod || !moduleHasForm(mod.number, CHEM_SLUG)) throw new UserError("Módulo inválido");
  const perms = await getModulePerms(user, mod.id);
  if (!perms?.canSubmitForms) throw new UserError("No tienes permiso para llenar este formulario.");
}

// ───────────────────────── Movimientos ─────────────────────────

/** Serializa todo lo que cambia el saldo de un químico: dos iPads no pueden sacar lo mismo a la vez. */
const lockChemical = (tx: Tx, id: string) => tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${`chemical:${id}`}))`;

const loadMovements = (tx: Tx, chemicalId: string): Promise<BalanceMovement[]> =>
  tx.chemicalMovement.findMany({
    where: { chemicalId, voidedAt: null },
    select: { id: true, type: true, quantity: true, occurredAt: true, createdAt: true },
  });

async function nextFolio(tx: Tx) {
  const [{ value }] = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "folio_counter" ("key", "value") VALUES (${CHEM_FORMAT}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
    RETURNING "value"`;
  return value;
}

export type CreatedMovement = { id: string; folio: number; balance: number };
/** Si el error es de un campo, el asistente lo muestra junto a él. */
export type CreateMovementResult = { ok: true; data: CreatedMovement } | { ok: false; error: string; field?: MovementField };

class FieldError extends UserError {
  constructor(
    readonly field: MovementField,
    message: string,
  ) {
    super(message);
  }
}

export async function createMovement(input: MovementInput): Promise<CreateMovementResult> {
  const parsed = movementSchema.safeParse(input);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path[0];
    return { ok: false, error: firstIssue(parsed.error), field: MOVEMENT_FIELDS.find((f) => f === path) };
  }
  const d = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, d.moduleId);
    const isExit = d.type === "SALIDA";

    const data = await prisma.$transaction(async (tx) => {
      await lockChemical(tx, d.chemicalId);
      const [chemical, worker, area] = await Promise.all([
        tx.chemical.findUnique({ where: { id: d.chemicalId } }),
        tx.worker.findUnique({ where: { id: d.workerId } }),
        isExit ? tx.usageArea.findUnique({ where: { id: d.areaId } }) : null,
      ]);
      if (!chemical?.active) throw new FieldError("chemicalId", "El químico ya no está disponible. Elige otro.");
      if (!worker?.active) throw new FieldError("workerId", "El trabajador ya fue dado de baja. Elige otro.");
      if (isExit && !area?.active) throw new FieldError("areaId", "El área ya no está disponible. Elige otra.");

      const movements = await loadMovements(tx, chemical.id);
      const now = new Date(); // ya con el candado: el orden de captura es el real
      const candidate: BalanceMovement = {
        id: "new",
        type: d.type,
        quantity: d.quantity,
        occurredAt: resolveOccurredAt(d, now),
        createdAt: now,
      };
      if (isExit) {
        const available = availableAt(movements, candidate);
        if (d.quantity > available) {
          const left = formatAmount(available, chemical.measure);
          // Con fecha elegida, el límite es el de ese momento: puede no tener que ver con lo que hay hoy.
          if (d.when === "other" && movements.length > 0)
            throw new FieldError(
              "date",
              available === 0
                ? `En esa fecha y hora no había ${chemical.name} disponible. Revisa la fecha o registra antes la entrada.`
                : `Con esa fecha y hora solo se pueden sacar ${left} de ${chemical.name}.`,
            );
          throw new FieldError(
            "quantity",
            available === 0 ? `No queda ${chemical.name} en el inventario. Registra primero la entrada.` : `Solo quedan ${left} de ${chemical.name}.`,
          );
        }
      }
      const { balance } = runningBalances([...movements, candidate]);

      const folio = await nextFolio(tx);
      const m = await tx.chemicalMovement.create({
        data: {
          formatCode: CHEM_FORMAT,
          folio,
          type: d.type,
          occurredAt: candidate.occurredAt,
          createdAt: candidate.createdAt,
          chemicalId: chemical.id,
          chemicalName: chemical.name,
          measure: chemical.measure,
          quantity: d.quantity,
          areaId: area?.id ?? null,
          areaName: area?.name ?? null,
          workerId: worker.id,
          workerName: worker.name,
          observations: d.observations,
          recordedById: user.id,
        },
      });
      await audit(
        {
          userId: user.id,
          action: "chemical_movement.create",
          entity: "ChemicalMovement",
          entityId: m.id,
          summary: `Registró la ${MOVEMENT_TYPES[d.type].label.toLowerCase()} ${formatChemFolio(folio)}: ${formatAmount(d.quantity, chemical.measure)} de ${chemical.name}, ${worker.name}${area ? `, ${area.name}` : ""}`,
          after: {
            folio,
            type: d.type,
            date: dayOf(candidate.occurredAt),
            time: timeOf(candidate.occurredAt),
            chemical: chemical.name,
            quantity: d.quantity,
            measure: chemical.measure,
            worker: worker.name,
            area: area?.name ?? null,
            observations: d.observations,
            balance,
          },
        },
        tx,
      );
      return { id: m.id, folio, balance };
    });
    revalidate();
    return { ok: true, data };
  } catch (e) {
    return { ...fail(e), field: e instanceof FieldError ? e.field : undefined };
  }
}

/** Conteo físico: fija el saldo en lo que hay realmente. Solo administradores. */
export async function adjustStock(input: z.input<typeof adjustSchema>): Promise<ActionResult<CreatedMovement>> {
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede ajustar el inventario." };
    await requireFormAccess(user, d.moduleId);
    const data = await prisma.$transaction(async (tx) => {
      await lockChemical(tx, d.chemicalId);
      const chemical = await tx.chemical.findUnique({ where: { id: d.chemicalId } });
      if (!chemical) throw new UserError("Químico no encontrado");
      const movements = await loadMovements(tx, chemical.id);
      const before = runningBalances(movements).balance;
      const now = new Date();
      // Al minuto, como los demás movimientos (que nunca quedan en el futuro): lo que se capture después cuenta después.
      const occurredAt = startOfMinute(now);
      const folio = await nextFolio(tx);
      const m = await tx.chemicalMovement.create({
        data: {
          formatCode: CHEM_FORMAT,
          folio,
          type: "AJUSTE",
          occurredAt,
          createdAt: now,
          chemicalId: chemical.id,
          chemicalName: chemical.name,
          measure: chemical.measure,
          quantity: d.counted,
          systemQuantity: before,
          observations: d.reason,
          recordedById: user.id,
        },
      });
      await audit(
        {
          userId: user.id,
          action: "chemical_movement.adjust",
          entity: "ChemicalMovement",
          entityId: m.id,
          summary: `Ajustó ${chemical.name} por conteo físico (${formatChemFolio(folio)}): de ${formatAmount(before, chemical.measure)} a ${formatAmount(d.counted, chemical.measure)}. Motivo: ${d.reason}`,
          before: { balance: before },
          after: { folio, balance: d.counted, reason: d.reason },
        },
        tx,
      );
      return { id: m.id, folio, balance: d.counted };
    });
    revalidate();
    return { ok: true, data };
  } catch (e) {
    return fail(e);
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula un movimiento (no se borra). No se permite si dejaría el saldo en negativo. */
export async function voidMovement(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { id, reason } = parsed.data;
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    const m = await prisma.chemicalMovement.findUnique({ where: { id } });
    if (!m) return { ok: false, error: "Registro no encontrado" };

    await prisma.$transaction(async (tx) => {
      await lockChemical(tx, m.chemicalId);
      const rest = (await loadMovements(tx, m.chemicalId)).filter((x) => x.id !== id);
      if (runningBalances(rest).firstNegative)
        throw new UserError("No se puede anular: ya se registraron salidas que dependen de este movimiento. Anula primero esas salidas.");
      const { count } = await tx.chemicalMovement.updateMany({
        where: { id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "chemical_movement.void",
          entity: "ChemicalMovement",
          entityId: id,
          summary: `Anuló ${formatChemFolio(m.folio)} (${MOVEMENT_TYPES[m.type].label.toLowerCase()} de ${m.chemicalName}): ${reason}`,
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

// ───────────────────────── Catálogo de químicos ─────────────────────────

/** Serializa altas, cambios de nombre y reactivaciones de un catálogo (la comparación sin acentos no cabe en un índice único). */
const lockNames = (tx: Tx, key: "chemical" | "usage_area") => tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${`${key}:names`}))`;

async function assertUniqueChemical(tx: Tx, c: { name: string; brand: string | null }, exceptId?: string) {
  const active = await tx.chemical.findMany({ where: { active: true }, select: { id: true, name: true, brand: true } });
  const dup = active.find((x) => x.id !== exceptId && chemicalKey(x) === chemicalKey(c));
  if (dup) throw new UserError(`Ya está en la lista: ${dup.name}`);
}

export type SavedItem = { id: string; name: string };

const saveChemicalSchema = z.object({ moduleId: z.string().min(1), id: z.string().min(1).optional(), fields: chemicalSchema });

/** Alta (sin id) o edición de un químico. */
export async function saveChemical(input: { moduleId: string; id?: string; fields: ChemicalInput }): Promise<ActionResult<SavedItem>> {
  const parsed = saveChemicalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, fields } = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, moduleId);
    const data = await prisma.$transaction(async (tx) => {
      await lockNames(tx, "chemical");
      if (!id) {
        await assertUniqueChemical(tx, fields);
        const c = await tx.chemical.create({ data: { ...fields, createdById: user.id } });
        await audit({ userId: user.id, action: "chemical.create", entity: "Chemical", entityId: c.id, summary: `Agregó el químico ${c.name}`, after: fields }, tx);
        return { id: c.id, name: c.name };
      }
      await lockChemical(tx, id); // nadie registra movimientos mientras se revisa la unidad
      const before = await tx.chemical.findUnique({ where: { id }, include: { _count: { select: { movements: true } } } });
      if (!before) throw new UserError("Químico no encontrado");
      if (before.measure !== fields.measure && before._count.movements > 0)
        throw new UserError("Ya tiene movimientos: no se puede cambiar cómo se mide. Da de baja este químico y agrega otro.");
      if (before.active) await assertUniqueChemical(tx, fields, id);
      await tx.chemical.update({ where: { id }, data: fields });
      const old = Object.fromEntries(Object.keys(fields).map((k) => [k, before[k as keyof typeof fields]]));
      await audit({ userId: user.id, action: "chemical.update", entity: "Chemical", entityId: id, summary: `Editó el químico ${fields.name}`, before: old, after: fields }, tx);
      return { id, name: fields.name };
    });
    revalidate();
    return { ok: true, data };
  } catch (e) {
    return fail(e);
  }
}

const activeSchema = z.object({ moduleId: z.string().min(1), id: z.string().min(1), active: z.boolean() });

/** Dar de baja (archivar) o reactivar un químico. */
export async function setChemicalActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, active } = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, moduleId);
    await prisma.$transaction(async (tx) => {
      await lockNames(tx, "chemical");
      await lockChemical(tx, id);
      const c = await tx.chemical.findUnique({ where: { id } });
      if (!c) throw new UserError("Químico no encontrado");
      if (c.active === active) return;
      if (active) await assertUniqueChemical(tx, c, id);
      await tx.chemical.update({ where: { id }, data: { active } });
      await audit(
        {
          userId: user.id,
          action: active ? "chemical.restore" : "chemical.archive",
          entity: "Chemical",
          entityId: id,
          summary: `${active ? "Reactivó" : "Dio de baja"} el químico ${c.name}`,
          before: { active: c.active },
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

// ───────────────────────── Áreas de uso ─────────────────────────

async function assertUniqueArea(tx: Tx, name: string, exceptId?: string) {
  const active = await tx.usageArea.findMany({ where: { active: true }, select: { id: true, name: true } });
  const dup = active.find((a) => a.id !== exceptId && normalize(a.name) === normalize(name));
  if (dup) throw new UserError(`Ya está en la lista: ${dup.name}`);
}

const saveAreaSchema = z.object({ moduleId: z.string().min(1), id: z.string().min(1).optional(), name: areaNameSchema });

/** Alta (sin id) o cambio de nombre de un área. */
export async function saveArea(input: z.input<typeof saveAreaSchema>): Promise<ActionResult<SavedItem>> {
  const parsed = saveAreaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, name } = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, moduleId);
    const data = await prisma.$transaction(async (tx) => {
      await lockNames(tx, "usage_area");
      if (!id) {
        await assertUniqueArea(tx, name);
        const a = await tx.usageArea.create({ data: { name, createdById: user.id } });
        await audit({ userId: user.id, action: "usage_area.create", entity: "UsageArea", entityId: a.id, summary: `Agregó el área ${name}`, after: { name } }, tx);
        return { id: a.id, name };
      }
      const before = await tx.usageArea.findUnique({ where: { id } });
      if (!before) throw new UserError("Área no encontrada");
      if (before.name === name) return { id, name };
      if (before.active) await assertUniqueArea(tx, name, id);
      await tx.usageArea.update({ where: { id }, data: { name } });
      await audit(
        {
          userId: user.id,
          action: "usage_area.update",
          entity: "UsageArea",
          entityId: id,
          summary: `Cambió el nombre del área ${before.name} a ${name}`,
          before: { name: before.name },
          after: { name },
        },
        tx,
      );
      return { id, name };
    });
    revalidate();
    return { ok: true, data };
  } catch (e) {
    return fail(e);
  }
}

export async function setAreaActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, active } = parsed.data;
  try {
    const user = await requireUser();
    await requireFormAccess(user, moduleId);
    await prisma.$transaction(async (tx) => {
      await lockNames(tx, "usage_area");
      const a = await tx.usageArea.findUnique({ where: { id } });
      if (!a) throw new UserError("Área no encontrada");
      if (a.active === active) return;
      if (active) await assertUniqueArea(tx, a.name, id);
      await tx.usageArea.update({ where: { id }, data: { active } });
      await audit(
        {
          userId: user.id,
          action: active ? "usage_area.restore" : "usage_area.archive",
          entity: "UsageArea",
          entityId: id,
          summary: `${active ? "Reactivó" : "Dio de baja"} el área ${a.name}`,
          before: { active: a.active },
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
