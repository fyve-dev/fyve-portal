import { FolderOpen } from "lucide-react";
import { getAccessibleModules, requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { HomeExplorer, type HomeDoc, type HomeModule } from "@/components/shell/home-explorer";

export default async function HomePage() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  const moduleIds = modules.map((m) => m.id);

  // Solo documentos de módulos a los que el usuario tiene acceso (la búsqueda se hace en el cliente,
  // así es instantánea y no distingue acentos).
  const docs = await prisma.document.findMany({
    where: { moduleId: { in: moduleIds }, status: { not: "OBSOLETO" } },
    select: {
      id: true,
      code: true,
      title: true,
      moduleId: true,
      currentVersion: { select: { mimeType: true } },
    },
    orderBy: [{ code: "asc" }, { title: "asc" }],
    take: 3000,
  });

  const byId = new Map(modules.map((m) => [m.id, m]));
  const countBy = new Map<string, number>();
  for (const d of docs) countBy.set(d.moduleId, (countBy.get(d.moduleId) ?? 0) + 1);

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
  const firstName = user.name.split(" ")[0];

  return (
    <>
      <PageHeader eyebrow="Sistema de gestión de calidad · FSSC 22000" title={`Hola, ${firstName}`} />
      {modules.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderOpen />} title="Aún no tienes módulos asignados">
            Pide al administrador que te dé acceso a los módulos con los que trabajas.
          </EmptyState>
        </Card>
      ) : (
        <HomeExplorer modules={homeModules} docs={homeDocs} />
      )}
    </>
  );
}
