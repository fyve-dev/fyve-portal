import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { BACKDATE_DAYS, EQUIPMENT_SLUG } from "@/lib/equipment";
import { loadEquipmentStatus } from "@/lib/equipment-data";
import { moduleHasForm } from "@/lib/forms/registry";
import { addDays } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { EquipmentWizard } from "@/components/equipment/equipment-wizard";

export const metadata = { title: "Nueva inspección de equipos" };

export default async function NewEquipmentLogPage({ params }: PageProps<"/m/[module]/inspeccion-equipos/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, EQUIPMENT_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const today = todayISO();
  const minDate = addDays(today, -BACKDATE_DAYS);
  const [status, recent] = await Promise.all([
    loadEquipmentStatus(minDate),
    prisma.equipmentLog.findMany({ where: { voidedAt: null, date: { gte: isoToDate(minDate) } }, select: { id: true, date: true } }),
  ]);

  return (
    <EquipmentWizard
      data={{
        moduleId: mod.id,
        moduleSlug: mod.slug,
        userId: user.id,
        userName: user.name,
        today,
        minDate,
        ...status,
        taken: Object.fromEntries(recent.map((l) => [dateToISO(l.date), l.id])),
      }}
    />
  );
}
