import { forbidden, notFound } from "next/navigation";
import { CHEM_SLUG, minMovementDate } from "@/lib/chemicals";
import { loadBalances } from "@/lib/chemicals-data";
import { requireModule } from "@/lib/dal";
import { todayISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { ChemWizard } from "@/components/chemicals/chem-wizard";

export const metadata = { title: "Nuevo movimiento" };

export default async function NewMovementPage({ params }: PageProps<"/m/[module]/quimicos/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CHEM_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const [chemicals, workers, areas, balances] = await Promise.all([
    prisma.chemical.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, brand: true, measure: true, physicalHazard: true, hazardCodes: true, incompatibility: true },
    }),
    prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.usageArea.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    loadBalances(),
  ]);

  return (
    <ChemWizard
      data={{
        moduleId: mod.id,
        moduleSlug: mod.slug,
        userId: user.id,
        userName: user.name,
        today: todayISO(),
        minDate: minMovementDate(),
        chemicals: chemicals.map((c) => ({ ...c, balance: balances.current.get(c.id) ?? 0, peak: balances.peak.get(c.id) ?? 0 })),
        workers,
        areas,
      }}
    />
  );
}
