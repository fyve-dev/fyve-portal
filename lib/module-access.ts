import { z } from "./zod-es";

export type ModulePermissions = { canView: boolean; canUploadDocs: boolean; canSubmitForms: boolean };
/** Catálogos compartidos: no pertenecen a un módulo, se dan por usuario. */
export type CatalogPermissions = { canManageProducts: boolean; canManageSuppliers: boolean };
export type ModulePermission = keyof ModulePermissions;

/** Sin acceso al módulo, ningún permiso de escritura aplica. */
export function modulePermissions(access?: ModulePermissions | null): ModulePermissions {
  return {
    canView: access?.canView ?? false,
    canUploadDocs: !!access?.canView && access.canUploadDocs,
    canSubmitForms: !!access?.canView && access.canSubmitForms,
  };
}

/** Documentos y Formularios son independientes; ambos requieren Ver. */
export function setModulePermission<T extends ModulePermissions>(access: T, key: ModulePermission, value: boolean): T {
  if (key === "canView" && !value)
    return { ...access, canView: false, canUploadDocs: false, canSubmitForms: false };
  return { ...access, [key]: value, canView: key === "canView" ? value : access.canView || value };
}

export const moduleAccessSchema = z.strictObject({
  userId: z.string().min(1).max(100),
  rows: z.array(z.strictObject({
    moduleId: z.string().min(1).max(100),
    canView: z.boolean(),
    canUploadDocs: z.boolean(),
    canSubmitForms: z.boolean(),
  }).transform((r) => ({ ...r, canView: r.canView || r.canUploadDocs || r.canSubmitForms }))).min(1).max(100),
  catalogs: z.strictObject({ canManageProducts: z.boolean(), canManageSuppliers: z.boolean() }),
});

/** Evita guardar una matriz parcial, obsoleta o con módulos duplicados. */
export function hasCompleteModules(rows: { moduleId: string }[], modules: { id: string }[]) {
  const ids = new Set(rows.map((r) => r.moduleId));
  return ids.size === rows.length && ids.size === modules.length && modules.every((m) => ids.has(m.id));
}
