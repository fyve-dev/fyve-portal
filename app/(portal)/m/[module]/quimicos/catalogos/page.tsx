import { forbidden, notFound } from "next/navigation";
import { CHEM_FORMAT, CHEM_SLUG } from "@/lib/chemicals";
import { requireModule } from "@/lib/dal";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { CatalogAdmin } from "@/components/chemicals/catalog-admin";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Catálogos de químicos" };

export default async function ChemicalCatalogsPage({ params }: PageProps<"/m/[module]/quimicos/catalogos">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CHEM_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const [chemicals, areas, workers] = await Promise.all([
    prisma.chemical.findMany({
      orderBy: { name: "asc" },
      omit: { createdById: true, createdAt: true, updatedAt: true },
      include: { _count: { select: { movements: true } } },
    }),
    prisma.usageArea.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true, _count: { select: { movements: true } } } }),
    prisma.worker.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true, _count: { select: { chemicalMovements: true } } } }),
  ]);

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${CHEM_SLUG}`}
        backLabel="Despacho de químicos"
        eyebrow={CHEM_FORMAT}
        title="Catálogos"
        description="Lo que se puede elegir al registrar un movimiento. Dar de baja no borra nada. La lista de trabajadores es la misma de Buenas prácticas."
      />
      <CatalogAdmin
        moduleId={mod.id}
        chemicals={chemicals.map(({ _count, ...c }) => ({ ...c, movements: _count.movements }))}
        areas={areas.map(({ _count, ...a }) => ({ ...a, movements: _count.movements }))}
        workers={workers.map(({ _count, ...w }) => ({
          ...w,
          info: _count.chemicalMovements === 0 ? "Sin movimientos de químicos" : `${_count.chemicalMovements} ${_count.chemicalMovements === 1 ? "movimiento" : "movimientos"} de químicos`,
        }))}
      />
    </>
  );
}
