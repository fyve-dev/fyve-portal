import "server-only";
import type { HomeDoc, HomeModule } from "@/components/shell/home-explorer";
import { getAccessibleModules, type CurrentUser } from "@/lib/dal";
import { formsForModule } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";

type User = CurrentUser;

/** Tope de documentos que se envían al buscador (de sobra para FYVE; si se rebasa, se avisa). */
const SEARCH_LIMIT = 5000;

/** Módulos + documentos para el buscador de Inicio y de /modulos (solo lo que el usuario puede ver). */
export async function loadExplorer(user: User) {
  const modules = await getAccessibleModules(user);
  const moduleIds = modules.map((m) => m.id);
  const [counts, docs] = await Promise.all([
    // Conteos aparte: siempre exactos, aunque la lista de búsqueda tenga tope.
    prisma.document.groupBy({
      by: ["moduleId"],
      where: { moduleId: { in: moduleIds }, status: { not: "OBSOLETO" } },
      _count: true,
    }),
    prisma.document.findMany({
      where: { moduleId: { in: moduleIds }, status: { not: "OBSOLETO" } },
      select: { id: true, code: true, title: true, moduleId: true, currentVersion: { select: { mimeType: true } } },
      orderBy: [{ code: "asc" }, { title: "asc" }],
      take: SEARCH_LIMIT + 1,
    }),
  ]);
  const truncated = docs.length > SEARCH_LIMIT;
  if (truncated) docs.length = SEARCH_LIMIT;

  const byId = new Map(modules.map((m) => [m.id, m]));
  const countBy = new Map(counts.map((c) => [c.moduleId, c._count]));
  const homeModules: HomeModule[] = modules.map((m) => ({
    id: m.id,
    slug: m.slug,
    number: m.number,
    name: m.name,
    docCount: countBy.get(m.id) ?? 0,
  }));
  const homeDocs: HomeDoc[] = docs.map((d) => {
    const m = byId.get(d.moduleId)!;
    return {
      id: d.id,
      code: d.code,
      title: d.title,
      mimeType: d.currentVersion?.mimeType ?? "",
      moduleSlug: m.slug,
      moduleNumber: m.number,
      moduleName: m.name,
    };
  });
  return { modules, homeModules, homeDocs, truncated };
}

/** Formularios (registros) de los módulos visibles, con el permiso para llenarlos. */
export async function loadForms(user: User, modules?: Awaited<ReturnType<typeof getAccessibleModules>>) {
  const mods = modules ?? (await getAccessibleModules(user));
  const submit = user.isAdmin
    ? new Set(mods.map((m) => m.id))
    : new Set(
        (
          await prisma.moduleAccess.findMany({
            where: { userId: user.id, canView: true, canSubmitForms: true },
            select: { moduleId: true },
          })
        ).map((a) => a.moduleId),
      );
  return mods.flatMap((m) =>
    formsForModule(m.number).map((f) => ({
      ...f,
      href: `/m/${m.slug}/${f.slug}`,
      newHref: `/m/${m.slug}/${f.slug}/nueva`,
      moduleNumber: m.number,
      moduleName: m.name,
      canSubmit: submit.has(m.id),
    })),
  );
}
