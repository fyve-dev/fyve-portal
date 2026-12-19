import { notFound } from "next/navigation";
import { requireAdmin, requireModule } from "@/lib/dal";
import { EQUIPMENT_FORMAT, EQUIPMENT_SLUG } from "@/lib/equipment";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { EquipmentItemAdmin } from "@/components/equipment/item-admin";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Equipos a inspeccionar" };

export default async function EquipmentItemsPage({ params }: PageProps<"/m/[module]/inspeccion-equipos/equipos">) {
  await requireAdmin();
  const { module: slug } = await params;
  const { module: mod } = await requireModule(slug);
  if (!moduleHasForm(mod.number, EQUIPMENT_SLUG)) notFound();

  const items = await prisma.equipmentItem.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, frequency: true, active: true },
  });

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${EQUIPMENT_SLUG}`}
        backLabel="Inspección de equipos"
        eyebrow={EQUIPMENT_FORMAT}
        title="Equipos a inspeccionar"
        description="Lo que se revisa y cada cuánto. Los cambios aplican a las inspecciones nuevas; los registros pasados no cambian."
      />
      <EquipmentItemAdmin items={items} />
    </>
  );
}
