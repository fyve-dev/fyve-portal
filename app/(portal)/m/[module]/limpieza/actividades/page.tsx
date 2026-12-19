import { notFound } from "next/navigation";
import { CLEANING_SLUG } from "@/lib/cleaning";
import { requireAdmin, requireModule } from "@/lib/dal";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { ItemAdmin } from "@/components/cleaning/item-admin";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Actividades de limpieza" };

export default async function CleaningItemsPage({ params }: PageProps<"/m/[module]/limpieza/actividades">) {
  await requireAdmin();
  const { module: slug } = await params;
  const { module: mod } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CLEANING_SLUG)) notFound();

  const items = await prisma.cleaningItem.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, department: true, areaKey: true, name: true, frequency: true, active: true },
  });

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${CLEANING_SLUG}`}
        backLabel="Limpieza"
        eyebrow="FCAL-14 / FCAL-15 / FCAL-16"
        title="Actividades de limpieza"
        description="Lo que se revisa en cada área. Los cambios aplican a los checklists nuevos; los registros pasados no cambian."
      />
      <ItemAdmin items={items} />
    </>
  );
}
