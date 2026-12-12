import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { addDays } from "@/lib/hygiene";
import { BACKDATE_DAYS, defaultSlot, isSlot, TEMP_SLUG, UNIT_KEYS, type Slot } from "@/lib/temperatures";
import { prisma } from "@/lib/prisma";
import { TempWizard, type TempWizardData } from "@/components/temperatures/temp-wizard";

export const metadata = { title: "Nueva ronda de temperaturas" };

export default async function NewTempLogPage({ params }: PageProps<"/m/[module]/temperaturas/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, TEMP_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const today = todayISO();
  const minDate = addDays(today, -BACKDATE_DAYS);
  const [recent, lastLog] = await Promise.all([
    prisma.tempLog.findMany({
      where: { voidedAt: null, date: { gte: isoToDate(minDate) } },
      select: { id: true, date: true, slot: true },
    }),
    // Última ronda vigente: sus lecturas sirven de referencia en cada equipo.
    prisma.tempLog.findFirst({
      where: { voidedAt: null },
      orderBy: [{ date: "desc" }, { slot: "desc" }],
      select: {
        date: true,
        slot: true,
        readings: { select: { unitKey: true, tempC: true } },
      },
    }),
  ]);

  const taken = Object.fromEntries(recent.map((l) => [`${dateToISO(l.date)}|${l.slot}`, l.id]));
  // Sugerida por la hora; si ya está hecha hoy y la otra no, la otra.
  let suggestedSlot: Slot = defaultSlot();
  const other: Slot = suggestedSlot === 6 ? 12 : 6;
  if (taken[`${today}|${suggestedSlot}`] && !taken[`${today}|${other}`]) suggestedSlot = other;

  const last: TempWizardData["last"] = {};
  if (lastLog && isSlot(lastLog.slot)) {
    for (const r of lastLog.readings) {
      if (!UNIT_KEYS.includes(r.unitKey)) continue;
      last[r.unitKey] = {
        temp: r.tempC === null ? null : Number(r.tempC),
        date: dateToISO(lastLog.date),
        slot: lastLog.slot,
      };
    }
  }

  const data: TempWizardData = {
    moduleId: mod.id,
    moduleSlug: mod.slug,
    userId: user.id,
    userName: user.name,
    today,
    minDate,
    suggestedSlot,
    taken,
    last,
  };

  return <TempWizard data={data} />;
}
