"use server";

import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { failResult, UserError } from "./errors";
import { audit } from "./audit";
import { requireAdmin } from "./dal";
import type { ActionResult } from "./documents-actions";
import { prisma } from "./prisma";
import { hasCompleteModules, moduleAccessSchema } from "./module-access";

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._]{3,32}$/, "Usuario: 3 a 32 caracteres; solo letras, números, punto o guion bajo");
const password = z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(128);
const role = z.enum(["admin", "employee"]);
const optionalText = z
  .string()
  .trim()
  .max(120)
  .transform((s) => s || null);

const createSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre").max(120),
  username,
  password,
  jobTitle: optionalText,
  role,
});

function fail(e: unknown): { ok: false; error: string } {
  return failResult(e, "users");
}

export async function createUser(input: z.input<typeof createSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const admin = await requireAdmin();
    const d = parsed.data;
    if (await prisma.user.findUnique({ where: { username: d.username } }))
      return { ok: false, error: `El usuario “${d.username}” ya existe` };

    const id = randomUUID();
    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id,
          name: d.name,
          username: d.username,
          displayUsername: d.username,
          email: `${d.username}@usuarios.fyve.local`, // Better Auth requiere email; no se usa
          emailVerified: true,
          role: d.role,
          jobTitle: d.jobTitle,
          accounts: {
            create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(d.password) },
          },
        },
      });
      await audit(
        {
          userId: admin.id,
          action: "user.create",
          entity: "User",
          entityId: id,
          summary: `Creó al usuario ${d.username} (${d.role === "admin" ? "administrador" : "empleado"})`,
          after: { name: d.name, username: d.username, role: d.role, jobTitle: d.jobTitle },
        },
        tx,
      );
    });
    revalidatePath("/admin/usuarios");
    return { ok: true, data: { id } };
  } catch (e) {
    return fail(e);
  }
}

const updateSchema = z.object({
  userId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  jobTitle: optionalText,
  role,
});

export async function updateUser(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const admin = await requireAdmin();
    const { userId, ...data } = parsed.data;
    const before = await prisma.user.findUnique({ where: { id: userId } });
    if (!before) return { ok: false, error: "Usuario no encontrado" };
    if (userId === admin.id && data.role !== "admin")
      return { ok: false, error: "No puedes quitarte el rol de administrador a ti mismo" };

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data });
      // Si cambia el rol, cerrar sesiones para que tome efecto de inmediato.
      if (before.role !== data.role) await tx.session.deleteMany({ where: { userId } });
      await audit(
        {
          userId: admin.id,
          action: "user.update",
          entity: "User",
          entityId: userId,
          summary: `Editó al usuario ${before.username}`,
          before: { name: before.name, jobTitle: before.jobTitle, role: before.role },
          after: data,
        },
        tx,
      );
    });
    revalidatePath("/admin/usuarios", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const resetSchema = z.object({ userId: z.string().min(1).max(100), password });

export async function resetPassword(input: z.input<typeof resetSchema>): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const admin = await requireAdmin();
    const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
    if (!user) return { ok: false, error: "Usuario no encontrado" };
    const hash = await hashPassword(parsed.data.password);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.account.updateMany({
        where: { userId: user.id, providerId: "credential" },
        data: { password: hash },
      });
      if (updated.count === 0) {
        await tx.account.create({
          data: { id: randomUUID(), accountId: user.id, providerId: "credential", userId: user.id, password: hash },
        });
      }
      if (user.id !== admin.id) await tx.session.deleteMany({ where: { userId: user.id } });
      await audit(
        { userId: admin.id, action: "user.reset_password", entity: "User", entityId: user.id, summary: `Cambió la contraseña de ${user.username}` },
        tx,
      );
    });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const activeSchema = z.object({ userId: z.string().min(1).max(100), active: z.boolean() });

export async function setUserActive(raw: z.input<typeof activeSchema>): Promise<ActionResult> {
  const parsed = activeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  const input = parsed.data;
  try {
    const admin = await requireAdmin();
    if (input.userId === admin.id) return { ok: false, error: "No puedes desactivar tu propia cuenta" };
    const user = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) return { ok: false, error: "Usuario no encontrado" };
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { banned: !input.active, banReason: input.active ? null : "Cuenta desactivada por el administrador" },
      });
      if (!input.active) await tx.session.deleteMany({ where: { userId: user.id } });
      await audit(
        {
          userId: admin.id,
          action: input.active ? "user.activate" : "user.deactivate",
          entity: "User",
          entityId: user.id,
          summary: `${input.active ? "Reactivó" : "Desactivó"} al usuario ${user.username}`,
        },
        tx,
      );
    });
    revalidatePath("/admin/usuarios", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Guarda permisos independientes sin borrar filas ni modificar permisos heredados. */
export async function saveModuleAccess(input: z.input<typeof moduleAccessSchema>): Promise<ActionResult> {
  const parsed = moduleAccessSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  try {
    const admin = await requireAdmin();
    const { userId, rows, catalogs } = parsed.data;
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new UserError("Usuario no encontrado");
      if (user.role === "admin") throw new UserError("Los administradores ya tienen acceso completo.");
      const modules = await tx.module.findMany({ select: { id: true } });
      if (!hasCompleteModules(rows, modules))
        throw new UserError("La lista de módulos cambió o está incompleta. Recarga la página e intenta de nuevo.");

      const select = {
        moduleId: true, canView: true, canUploadDocs: true, canSubmitForms: true,
        canSignAsInspector: true, canApprove: true,
      } as const;
      const before = await tx.moduleAccess.findMany({ where: { userId }, select });
      const existing = new Map(before.map((r) => [r.moduleId, r]));
      for (const row of rows) {
        const { moduleId, ...data } = row;
        const previous = existing.get(row.moduleId);
        if (!previous && !data.canView) continue;
        if (previous && previous.canView === data.canView && previous.canUploadDocs === data.canUploadDocs && previous.canSubmitForms === data.canSubmitForms) continue;
        await tx.moduleAccess.upsert({
          where: { userId_moduleId: { userId, moduleId: row.moduleId } },
          create: { userId, moduleId, ...data },
          update: data,
        });
      }
      const after = await tx.moduleAccess.findMany({ where: { userId }, select });
      await audit(
        {
          userId: admin.id,
          action: "user.update_access",
          entity: "User",
          entityId: userId,
          summary: `Actualizó los permisos de ${user.username} (${rows.filter((r) => r.canView).length} módulos)`,
          before,
          after,
        },
        tx,
      );

      const prev = { canManageProducts: user.canManageProducts, canManageSuppliers: user.canManageSuppliers };
      if (prev.canManageProducts !== catalogs.canManageProducts || prev.canManageSuppliers !== catalogs.canManageSuppliers) {
        await tx.user.update({ where: { id: userId }, data: catalogs });
        const granted = [catalogs.canManageProducts && "Productos", catalogs.canManageSuppliers && "Proveedores"].filter(Boolean);
        await audit(
          {
            userId: admin.id,
            action: "user.update_catalog_access",
            entity: "User",
            entityId: userId,
            summary: `Actualizó los catálogos que gestiona ${user.username} (${granted.join(" y ") || "ninguno"})`,
            before: prev,
            after: catalogs,
          },
          tx,
        );
      }
    }, { timeout: 15000 });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
