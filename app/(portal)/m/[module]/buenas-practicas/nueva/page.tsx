import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { CRITERIA_KEYS, HYGIENE_SLUG, REINCIDENCE_DAYS } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { HygieneWizard, type HygieneWizardData } from "@/components/hygiene/hygiene-wizard";

export const metadata = { title: "Nueva revisión" };

const DAY = 86_400_000;

export default async function NewHygieneCheckPage({ params }: PageProps<"/m/[module]/buenas-practicas/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, HYGIENE_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const today = todayISO();
  const since = new Date(isoToDate(today).getTime() - REINCIDENCE_DAYS * DAY);
  const [workers, last, issues, recent] = await Promise.all([
    prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    // Asistencia de la última revisión: se preselecciona (casi siempre vienen los mismos).
    prisma.hygieneCheck.findFirst({
      where: { voidedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: { rows: { select: { workerId: true } } },
    }),
    prisma.hygieneCheckRow.findMany({
      where: { conforming: false, check: { voidedAt: null, date: { gte: since } } },
      select: {
        workerId: true,
        check: { select: { date: true } },
        clean: true,
        healthy: true,
        uniformPpe: true,
        noJewelry: true,
        handWashing: true,
        hairnetMask: true,
        shortNails: true,
      },
      orderBy: { check: { date: "desc" } },
    }),
    prisma.hygieneCheck.findMany({
      where: { voidedAt: null, date: { gte: new Date(isoToDate(today).getTime() - 60 * DAY) } },
      select: { id: true, date: true },
    }),
  ]);

  const recentIssues: HygieneWizardData["recentIssues"] = {};
  for (const r of issues) {
    (recentIssues[r.workerId] ??= []).push({ date: dateToISO(r.check.date), criteria: CRITERIA_KEYS.filter((k) => !r[k]) });
  }

  const data: HygieneWizardData = {
    moduleId: mod.id,
    moduleSlug: mod.slug,
    userId: user.id,
    userName: user.name,
    today,
    workers,
    lastPresentIds: last?.rows.map((r) => r.workerId) ?? [],
    recentIssues,
    takenDates: Object.fromEntries(recent.map((c) => [dateToISO(c.date), c.id])),
  };

  return <HygieneWizard data={data} />;
}
