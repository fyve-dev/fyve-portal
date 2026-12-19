import type { Prisma } from "@prisma/client";
import { FlaskConical, ListChecks } from "lucide-react";
import { notFound } from "next/navigation";
import { CHEM_SLUG, dayOf, dayRange, parseChemFilters, timeLabel } from "@/lib/chemicals";
import { loadBalances } from "@/lib/chemicals-data";
import { requireModule } from "@/lib/dal";
import { todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { findSection, moduleLabel, sectionHref, sectionLabel } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { ChemView, type MovementRow, type StockCard } from "@/components/chemicals/chem-view";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Despacho de sustancias químicas" };

const LIMIT = 400;

export default async function ChemicalsPage({ params, searchParams }: PageProps<"/m/[module]/quimicos">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === CHEM_SLUG);
  if (!form) notFound();
  const section = findSection(mod.number, form.section);

  const f = parseChemFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${CHEM_SLUG}`;

  const [balances, chemicals] = await Promise.all([loadBalances(), prisma.chemical.findMany({ orderBy: { name: "asc" } })]);

  // Los dados de baja solo se muestran mientras les quede algo.
  const stock: StockCard[] = chemicals
    .map((c) => {
      const last = balances.last.get(c.id);
      return {
        id: c.id,
        name: c.name,
        brand: c.brand,
        measure: c.measure,
        balance: balances.current.get(c.id) ?? 0,
        last: last ? formatDateTime(last) : null,
        active: c.active,
      };
    })
    .filter((c) => c.active || c.balance !== 0);

  let rows: MovementRow[] = [];
  let total = 0;
  let workers: { id: string; name: string; active: boolean }[] = [];
  let areas: { id: string; name: string; active: boolean }[] = [];
  if (f.view === "log") {
    const where: Prisma.ChemicalMovementWhereInput = {
      voidedAt: f.status === "void" ? { not: null } : null,
      ...(f.from || f.to ? { occurredAt: { ...(f.from ? { gte: dayRange(f.from, f.from).gte } : {}), lt: dayRange(f.to || f.from, f.to || f.from).lt } } : {}),
      ...(f.chemical ? { chemicalId: f.chemical } : {}),
      ...(f.worker ? { workerId: f.worker } : {}),
      ...(f.area ? { areaId: f.area } : {}),
      ...(f.type !== "all" ? { type: f.type } : {}),
    };
    const pick = { id: true, name: true, active: true } as const;
    const [movements, count, w, a] = await Promise.all([
      prisma.chemicalMovement.findMany({
        where,
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        take: LIMIT,
        include: { recordedBy: { select: { name: true } } },
      }),
      prisma.chemicalMovement.count({ where }),
      prisma.worker.findMany({ where: { OR: [{ active: true }, { chemicalMovements: { some: {} } }] }, orderBy: { name: "asc" }, select: pick }),
      prisma.usageArea.findMany({ where: { OR: [{ active: true }, { movements: { some: {} } }] }, orderBy: { name: "asc" }, select: pick }),
    ]);
    workers = w;
    areas = a;
    total = count;
    rows = movements.map((m) => ({
      id: m.id,
      folio: m.folio,
      type: m.type,
      date: dayOf(m.occurredAt),
      time: timeLabel(m.occurredAt),
      chemicalName: m.chemicalName,
      measure: m.measure,
      quantity: m.quantity,
      diff: m.type === "AJUSTE" ? m.quantity - (m.systemQuantity ?? 0) : null,
      after: balances.after.get(m.id) ?? null,
      area: m.areaName,
      worker: m.workerName,
      recordedBy: m.recordedBy.name,
      observations: m.observations,
      voided: !!m.voidedAt,
    }));
  }
  const option = (x: { id: string; name: string; active: boolean; brand?: string | null }) => ({
    value: x.id,
    label: x.name,
    hint: [x.brand, x.active ? null : "De baja"].filter(Boolean).join(" · ") || undefined,
  });

  return (
    <>
      <PageHeader
        backHref={section ? sectionHref(mod.slug, section) : `/m/${mod.slug}`}
        backLabel={section ? sectionLabel(section) : moduleLabel(mod.number, mod.name)}
        eyebrow={`${section ? `Carpeta ${section.key}` : `Módulo ${mod.number}`} · ${form.codes.join(" / ")}`}
        title={form.title}
        actions={
          perms.canSubmitForms && (
            <>
              <ButtonLink href={`${base}/catalogos`} variant="secondary" size="lg">
                <ListChecks /> Catálogos
              </ButtonLink>
              <ButtonLink href={`${base}/nueva`} variant="brand" size="lg">
                <FlaskConical /> {form.newLabel}
              </ButtonLink>
            </>
          )
        }
      />
      <ChemView
        moduleId={mod.id}
        base={base}
        canAdjust={user.isAdmin}
        stock={stock}
        rows={rows}
        total={total}
        filters={f}
        options={{ chemicals: chemicals.map(option), workers: workers.map(option), areas: areas.map(option) }}
        today={today}
      />
    </>
  );
}
