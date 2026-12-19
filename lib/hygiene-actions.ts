"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { CHEM_SLUG } from "./chemicals";
import { CLEANING_SLUG } from "./cleaning";
import { failResult, UserError } from "./errors";
import { audit } from "./audit";
import { getModulePerms, requireUser, type CurrentUser } from "./dal";
import type { ActionResult } from "./documents-actions";
import { formatISODate, isoToDate } from "./entries";
import { moduleHasForm } from "./forms/registry";
import {
  CRITERIA,
  CRITERIA_KEYS,
  formatHygieneFolio,
  HYGIENE_FORMAT,
  HYGIENE_SLUG,
  hygieneSchema,
  rowConforms,
  workerNameSchema,
  type HygieneInput,
} from "./hygiene";
import { prisma } from "./prisma";
import { normalize } from "./utils";

function fail(e: unknown): { ok: false; error: string } {
  return failResult(e, "hygiene");
}

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";

/** Módulo con el formulario FCAL-02 y permiso de llenar formularios en él. */
async function requireFormAccess(user: CurrentUser, moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true, slug: true } });
  if (!mod || !moduleHasForm(mod.number, HYGIENE_SLUG)) throw new UserError("Módulo inválido");
  const perms = await getModulePerms(user, mod.id);
  if (!perms?.canSubmitForms) throw new UserError("No tienes permiso para llenar este formulario.");
  return mod;
}

const revalidate = (slug: string) => revalidatePath(`/m/${slug}`, "layout");

/** Formularios que usan la lista de trabajadores: FCAL-02 (módulo 03), FCAL-27 (04) y FCAL-14/15/16 (06). */
const WORKER_FORMS = [HYGIENE_SLUG, CHEM_SLUG, CLEANING_SLUG];

async function requireWorkerAccess(user: CurrentUser, moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, number: true } });
  if (!mod || !WORKER_FORMS.some((slug) => moduleHasForm(mod.number, slug))) throw new UserError("Módulo inválido");
  const perms = await getModulePerms(user, mod.id);
  if (!perms?.canSubmitForms) throw new UserError("No tienes permiso para administrar trabajadores.");
}

const revalidateWorkers = () => revalidatePath("/m/[module]", "layout");

// ───────────────────────── Revisión diaria ─────────────────────────

export type CreatedHygieneCheck = { id: string; folio: number; conforming: boolean; observations: number };
export type CreateHygieneResult = { ok: true; data: CreatedHygieneCheck } | { ok: false; error: string; existingId?: string };

export async function createHygieneCheck(input: HygieneInput): Promise<CreateHygieneResult> {
  const parsed = hygieneSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const d = parsed.data;
  try {
    const user = await requireUser();
    const mod = await requireFormAccess(user, d.moduleId);

    const workers = await prisma.worker.findMany({
      where: { id: { in: d.rows.map((r) => r.workerId) } },
      select: { id: true, name: true, active: true },
    });
    const byId = new Map(workers.map((w) => [w.id, w]));
    const missing = d.rows.find((r) => !byId.get(r.workerId)?.active);
    if (missing) return { ok: false, error: "Uno de los trabajadores ya fue dado de baja. Recarga la página." };

    // Conformidad calculada aquí; no se confía en lo que mande el navegador.
    const rows = d.rows.map((r) => {
      const conforming = rowConforms(r);
      return {
        workerId: r.workerId,
        workerName: byId.get(r.workerId)!.name,
        ...Object.fromEntries(CRITERIA_KEYS.map((k) => [k, r[k]])),
        conforming,
        observation: conforming ? null : r.observation,
        correctiveAction: conforming ? null : r.correctiveAction,
      } as Record<(typeof CRITERIA_KEYS)[number], boolean> & {
        workerId: string;
        workerName: string;
        conforming: boolean;
        observation: string | null;
        correctiveAction: string | null;
      };
    });
    const failed = rows.filter((r) => !r.conforming);
    const conforming = failed.length === 0;
    const date = isoToDate(d.date);

    const created = await prisma.$transaction(async (tx) => {
      // Una revisión vigente por día: el candado serializa capturas simultáneas del mismo día.
      await tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext(${`${HYGIENE_FORMAT}:${d.date}`}))`;
      const existing = await tx.hygieneCheck.findFirst({ where: { date, voidedAt: null }, select: { id: true } });
      if (existing) return { existingId: existing.id } as const;

      const [{ value: folio }] = await tx.$queryRaw<{ value: number }[]>`
        INSERT INTO "folio_counter" ("key", "value") VALUES (${HYGIENE_FORMAT}, 1)
        ON CONFLICT ("key") DO UPDATE SET "value" = "folio_counter"."value" + 1
        RETURNING "value"`;

      const check = await tx.hygieneCheck.create({
        data: {
          formatCode: HYGIENE_FORMAT,
          folio,
          date,
          conforming,
          reviewedById: user.id,
          rows: { create: rows },
        },
      });
      await audit(
        {
          userId: user.id,
          action: "hygiene.create",
          entity: "HygieneCheck",
          entityId: check.id,
          summary:
            `Registró la revisión ${formatHygieneFolio(folio)} del ${formatISODate(d.date)}: ${rows.length} ${rows.length === 1 ? "trabajador" : "trabajadores"}` +
            (conforming ? ", todos cumplen" : ` — ${failed.length} con observaciones`),
          after: {
            folio,
            date: d.date,
            conforming,
            rows: rows.map((r) => ({
              worker: r.workerName,
              conforming: r.conforming,
              ...(r.conforming
                ? {}
                : {
                    failed: CRITERIA_KEYS.filter((k) => !r[k]).map((k) => CRITERIA[k].label),
                    observation: r.observation,
                    correctiveAction: r.correctiveAction,
                  }),
            })),
          },
        },
        tx,
      );
      return { check } as const;
    });

    if ("existingId" in created)
      return { ok: false, error: `Ya existe la revisión del ${formatISODate(d.date)}.`, existingId: created.existingId };

    revalidate(mod.slug);
    return { ok: true, data: { id: created.check.id, folio: created.check.folio, conforming, observations: failed.length } };
  } catch (e) {
    return fail(e);
  }
}

const voidSchema = z.object({
  id: z.string().min(1),
  reason: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

/** Anula una revisión (no se borra): queda en el historial con motivo, fecha y quién la anuló. */
export async function voidHygieneCheck(input: z.input<typeof voidSchema>): Promise<ActionResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const user = await requireUser();
    if (!user.isAdmin) return { ok: false, error: "Solo un administrador puede anular registros." };
    const check = await prisma.hygieneCheck.findUnique({ where: { id: parsed.data.id } });
    if (!check) return { ok: false, error: "Registro no encontrado" };
    if (check.voidedAt) return { ok: false, error: "Este registro ya está anulado." };

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.hygieneCheck.updateMany({
        where: { id: check.id, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: parsed.data.reason },
      });
      if (count === 0) throw new UserError("Este registro ya está anulado.");
      await audit(
        {
          userId: user.id,
          action: "hygiene.void",
          entity: "HygieneCheck",
          entityId: check.id,
          summary: `Anuló la revisión ${formatHygieneFolio(check.folio)}: ${parsed.data.reason}`,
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

// ───────────────────────── Trabajadores ─────────────────────────

/**
 * ¿Ya hay un trabajador activo con ese nombre (sin importar acentos ni mayúsculas)?
 * Se llama dentro de la transacción después de `lockWorkerNames`, para que dos personas
 * que agregan al mismo trabajador a la vez no creen dos registros.
 */
async function sameNameActive(tx: Prisma.TransactionClient, name: string, exceptId?: string) {
  const target = normalize(name);
  const active = await tx.worker.findMany({ where: { active: true }, select: { id: true, name: true } });
  return active.find((w) => w.id !== exceptId && normalize(w.name) === target) ?? null;
}

/** Serializa altas, cambios de nombre y reactivaciones (la comparación sin acentos no cabe en un índice único). */
const lockWorkerNames = (tx: Prisma.TransactionClient) => tx.$queryRaw`SELECT 1 AS "ok" FROM pg_advisory_xact_lock(hashtext('worker:names'))`;

export type WorkerData = { id: string; name: string };

const addSchema = z.object({ moduleId: z.string().min(1), name: workerNameSchema });

export async function addWorker(input: z.input<typeof addSchema>): Promise<ActionResult<WorkerData>> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, name } = parsed.data;
  try {
    const user = await requireUser();
    await requireWorkerAccess(user, moduleId);
    const worker = await prisma.$transaction(async (tx) => {
      await lockWorkerNames(tx);
      const dup = await sameNameActive(tx, name);
      if (dup) throw new UserError(`Ya está en la lista: ${dup.name}`);
      const w = await tx.worker.create({ data: { name, createdById: user.id }, select: { id: true, name: true } });
      await audit({ userId: user.id, action: "worker.create", entity: "Worker", entityId: w.id, summary: `Agregó al trabajador ${name}`, after: { name } }, tx);
      return w;
    });
    revalidateWorkers();
    return { ok: true, data: worker };
  } catch (e) {
    return fail(e);
  }
}

const renameSchema = z.object({ moduleId: z.string().min(1), id: z.string().min(1), name: workerNameSchema });

export async function renameWorker(input: z.input<typeof renameSchema>): Promise<ActionResult> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, name } = parsed.data;
  try {
    const user = await requireUser();
    await requireWorkerAccess(user, moduleId);
    const before = await prisma.worker.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Trabajador no encontrado" };
    if (before.name === name) return { ok: true };
    await prisma.$transaction(async (tx) => {
      await lockWorkerNames(tx);
      // Se relee dentro del candado: pudo reactivarse mientras tanto.
      const current = await tx.worker.findUniqueOrThrow({ where: { id }, select: { active: true } });
      if (current.active) {
        const dup = await sameNameActive(tx, name, id);
        if (dup) throw new UserError(`Ya está en la lista: ${dup.name}`);
      }
      await tx.worker.update({ where: { id }, data: { name } });
      await audit(
        {
          userId: user.id,
          action: "worker.update",
          entity: "Worker",
          entityId: id,
          summary: `Cambió el nombre de ${before.name} a ${name}`,
          before: { name: before.name },
          after: { name },
        },
        tx,
      );
    });
    revalidateWorkers();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const activeSchema = z.object({ moduleId: z.string().min(1), id: z.string().min(1), active: z.boolean() });

/** Dar de baja (archivar) o reactivar. Nunca se borra: sus revisiones pasadas lo conservan. */
export async function setWorkerActive(input: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { moduleId, id, active } = parsed.data;
  try {
    const user = await requireUser();
    await requireWorkerAccess(user, moduleId);
    const before = await prisma.worker.findUnique({ where: { id } });
    if (!before) return { ok: false, error: "Trabajador no encontrado" };
    if (before.active === active) return { ok: true };
    await prisma.$transaction(async (tx) => {
      await lockWorkerNames(tx);
      if (active) {
        // Nombre releído dentro del candado: pudo cambiar mientras tanto.
        const current = await tx.worker.findUniqueOrThrow({ where: { id }, select: { name: true } });
        const dup = await sameNameActive(tx, current.name, id);
        if (dup) throw new UserError(`Ya hay un trabajador activo con ese nombre: ${dup.name}`);
      }
      await tx.worker.update({ where: { id }, data: { active } });
      await audit(
        {
          userId: user.id,
          action: active ? "worker.restore" : "worker.archive",
          entity: "Worker",
          entityId: id,
          summary: active ? `Reactivó al trabajador ${before.name}` : `Dio de baja al trabajador ${before.name}`,
          before: { active: before.active },
          after: { active },
        },
        tx,
      );
    });
    revalidateWorkers();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
