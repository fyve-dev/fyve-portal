import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, formatISODate } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { HYGIENE_SLUG } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/card";
import { WorkerAdmin, type WorkerRow } from "@/components/hygiene/worker-admin";

export const metadata = { title: "Trabajadores" };

export default async function WorkersPage({ params }: PageProps<"/m/[module]/buenas-practicas/trabajadores">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, HYGIENE_SLUG)) notFound();
  if (!perms.canSubmitForms) forbidden();

  const [workers, last] = await Promise.all([
    prisma.worker.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true, _count: { select: { rows: true } } } }),
    // Última revisión vigente de cada trabajador.
    prisma.hygieneCheckRow.findMany({
      where: { check: { voidedAt: null } },
      orderBy: { check: { date: "desc" } },
      distinct: ["workerId"],
      select: { workerId: true, check: { select: { date: true } } },
    }),
  ]);
  const lastBy = new Map(last.map((l) => [l.workerId, dateToISO(l.check.date)]));

  const rows: WorkerRow[] = workers.map((w) => ({
    id: w.id,
    name: w.name,
    active: w.active,
    info:
      (w._count.rows === 0 ? "Sin revisiones" : `${w._count.rows} ${w._count.rows === 1 ? "revisión" : "revisiones"}`) +
      (lastBy.has(w.id) ? ` · última ${formatISODate(lastBy.get(w.id)!)}` : ""),
  }));

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}/${HYGIENE_SLUG}`}
        backLabel="Buenas prácticas"
        eyebrow="FCAL-02 · Personal operativo"
        title="Trabajadores"
        description="La lista que aparece en la revisión diaria. Dar de baja no borra a nadie: sus revisiones pasadas se conservan."
      />
      <WorkerAdmin moduleId={mod.id} rows={rows} />
    </>
  );
}
