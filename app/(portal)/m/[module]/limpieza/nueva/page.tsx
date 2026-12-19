import { forbidden, notFound } from "next/navigation";
import { BACKDATE_DAYS, CLEANING_SLUG, isDepartment } from "@/lib/cleaning";
import { loadCleaningStatus } from "@/lib/cleaning-data";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { addDays } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { CleaningWizard } from "@/components/cleaning/cleaning-wizard";

export const metadata = { title: "Nuevo checklist de limpieza" };

export default async function NewCleaningLogPage({ params, searchParams }: PageProps<"/m/[module]/limpieza/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, CLEANING_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const { department } = await searchParams;
  const today = todayISO();
  const minDate = addDays(today, -BACKDATE_DAYS);
  const [status, recent, workers] = await Promise.all([
    loadCleaningStatus(minDate),
    prisma.cleaningLog.findMany({ where: { voidedAt: null, date: { gte: isoToDate(minDate) } }, select: { id: true, date: true, department: true } }),
    prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <CleaningWizard
      data={{
        moduleId: mod.id,
        moduleSlug: mod.slug,
        userId: user.id,
        userName: user.name,
        today,
        minDate,
        department: isDepartment(department) ? department : null,
        ...status,
        taken: Object.fromEntries(recent.map((l) => [`${l.department}|${dateToISO(l.date)}`, l.id])),
        workers,
      }}
    />
  );
}
