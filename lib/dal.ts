import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { modulePermissions, type CatalogPermissions, type ModulePermissions } from "./module-access";

export type { ModulePermissions } from "./module-access";

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  role: "admin" | "employee";
  jobTitle: string | null;
  isAdmin: boolean;
} & CatalogPermissions;

const FULL_ACCESS: ModulePermissions = { canView: true, canUploadDocs: true, canSubmitForms: true };

/** Usuario de la sesión o null. Deduplicado por request. */
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.banned) return null;
  const u = session.user;
  const role = u.role === "admin" ? "admin" : "employee";
  return {
    id: u.id,
    name: u.name,
    username: u.username ?? "",
    role,
    jobTitle: (u.jobTitle as string | null | undefined) ?? null,
    isAdmin: role === "admin",
    canManageProducts: role === "admin" || u.canManageProducts === true,
    canManageSuppliers: role === "admin" || u.canManageSuppliers === true,
  };
});

/** Usuario actual; redirige a /login si no hay sesión. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) forbidden();
  return user;
}

/** Administradores, o empleados con permiso para gestionar ese catálogo. */
export async function requireCatalog(catalog: "products" | "suppliers"): Promise<CurrentUser> {
  const user = await requireUser();
  if (!(catalog === "products" ? user.canManageProducts : user.canManageSuppliers)) forbidden();
  return user;
}

/** Módulos visibles para el usuario, en orden. */
export const getAccessibleModules = cache(async (user: CurrentUser) => {
  if (user.isAdmin) {
    return prisma.module.findMany({ orderBy: { order: "asc" } });
  }
  return prisma.module.findMany({
    where: { access: { some: { userId: user.id, canView: true } } },
    orderBy: { order: "asc" },
  });
});

/**
 * Carga un módulo por slug y verifica que el usuario lo pueda ver.
 * 404 si no existe, 403 si no tiene acceso.
 */
export const requireModule = cache(async (slug: string) => {
  const user = await requireUser();
  const mod = await prisma.module.findUnique({ where: { slug } });
  if (!mod) notFound();
  if (user.isAdmin) return { user, module: mod, perms: FULL_ACCESS };

  const access = await prisma.moduleAccess.findUnique({
    where: { userId_moduleId: { userId: user.id, moduleId: mod.id } },
  });
  if (!access?.canView) forbidden();
  const perms = modulePermissions(access);
  return { user, module: mod, perms };
});

/** Igual que requireModule, pero por id (para server actions y route handlers). */
export async function requireModuleById(moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { slug: true } });
  if (!mod) notFound();
  return requireModule(mod.slug);
}

/** Permisos del usuario en un módulo, sin lanzar (para route handlers). null = sin acceso. */
export async function getModulePerms(user: CurrentUser, moduleId: string): Promise<ModulePermissions | null> {
  if (user.isAdmin) return FULL_ACCESS;
  const access = await prisma.moduleAccess.findUnique({
    where: { userId_moduleId: { userId: user.id, moduleId } },
  });
  if (!access?.canView) return null;
  return modulePermissions(access);
}
