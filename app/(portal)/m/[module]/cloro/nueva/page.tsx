import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { addDays } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { BACKDATE_DAYS, WATER_SLUG } from "@/lib/water";
import { WaterWizard } from "@/components/water/water-wizard";

export const metadata = { title: "Nueva revisión de cloro y pH" };

export default async function NewWaterCheckPage({ params }: PageProps<"/m/[module]/cloro/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, WATER_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const today = todayISO();
  const minDate = addDays(today, -BACKDATE_DAYS);
  const [recent, last] = await Promise.all([
    prisma.waterCheck.findMany({
      where: { voidedAt: null, date: { gte: isoToDate(minDate) } },
      select: { id: true, date: true },
    }),
    prisma.waterCheck.findFirst({
      where: { voidedAt: null },
      orderBy: { date: "desc" },
      select: { date: true, chlorinePpm: true, ph: true },
    }),
  ]);

  return (
    <WaterWizard
      data={{
        moduleId: mod.id,
        moduleSlug: mod.slug,
        userId: user.id,
        userName: user.name,
        today,
        minDate,
        taken: Object.fromEntries(recent.map((r) => [dateToISO(r.date), r.id])),
        last: last && { date: dateToISO(last.date), chlorinePpm: Number(last.chlorinePpm), ph: Number(last.ph) },
      }}
    />
  );
}
