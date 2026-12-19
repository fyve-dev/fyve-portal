import { findSection, moduleLabel, sectionHref, sectionLabel, sectionsForModule } from "./modules";
import { formsForModule } from "./forms/registry";

export type Breadcrumb = { label: string; href?: string };
export type BreadcrumbModule = { number: string; name: string; slug: string };

/** Páginas fijas dentro de un formulario (lo demás es un registro). */
const DETAIL_LABELS: Record<string, string> = { trabajadores: "Trabajadores", catalogos: "Catálogos", actividades: "Actividades", equipos: "Equipos" };

/** Jerarquía de páginas, independiente de cómo se llegó a ellas. Nunca muestra IDs. */
export function buildBreadcrumbs(pathname: string, modules: BreadcrumbModule[]): Breadcrumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Breadcrumb[] = [{ label: "Inicio", href: "/" }];
  const [section, slug, child, detail] = segments;

  if (!section) return [{ label: "Inicio" }];
  if (section === "modulos") return [...crumbs, { label: "Módulos" }];
  if (section === "formularios") return [...crumbs, { label: "Formularios" }];

  if (section === "admin") {
    crumbs.push({ label: slug === "productos" || slug === "proveedores" ? "Catálogos" : "Administración" });
    const sections: Record<string, string> = { usuarios: "Usuarios", productos: "Productos", proveedores: "Proveedores", auditoria: "Auditoría" };
    const label = sections[slug];
    if (!label) return crumbs;
    crumbs.push({ label, href: child ? `/admin/${slug}` : undefined });
    if (child) crumbs.push({ label: child === "nuevo" ? "Nuevo proveedor" : slug === "usuarios" ? "Detalle del usuario" : "Detalle del proveedor" });
    return crumbs;
  }

  if (section === "m") {
    crumbs.push({ label: "Módulos", href: "/modulos" });
    const mod = modules.find((m) => m.slug === slug);
    // No revela nombres de módulos que el usuario no puede ver.
    if (!mod) return [...crumbs, { label: "Módulo" }];
    crumbs.push({ label: moduleLabel(mod.number, mod.name), href: child ? `/m/${slug}` : undefined });
    if (child === "docs") {
      crumbs.push({ label: "Documento" });
    } else if (child === "carpeta") {
      const section = sectionsForModule(mod.number).find((x) => x.slug === detail);
      crumbs.push({ label: section ? sectionLabel(section) : "Carpeta" });
    } else if (child) {
      const form = formsForModule(mod.number).find((f) => f.slug === child);
      const section = findSection(mod.number, form?.section);
      if (section) crumbs.push({ label: sectionLabel(section), href: sectionHref(slug, section) });
      crumbs.push({ label: form?.shortTitle ?? "Formulario", href: detail ? `/m/${slug}/${child}` : undefined });
      if (detail)
        crumbs.push({ label: detail === "nueva" ? (form?.newLabel ?? "Nuevo registro") : (DETAIL_LABELS[detail] ?? "Detalle del registro") });
    }
    return crumbs;
  }

  return [...crumbs, { label: "Página" }];
}
