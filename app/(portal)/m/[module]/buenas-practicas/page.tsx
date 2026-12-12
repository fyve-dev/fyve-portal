import { ClipboardPlus, Users } from "lucide-react";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { addDays, CRITERIA_KEYS, HYGIENE_SLUG, parseHygieneFilters, weekDays } from "@/lib/hygiene";
import { prisma } from "@/lib/prisma";
import { moduleLabel } from "@/lib/modules";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { HygieneList, type HygieneRow, type WeekGrid } from "@/components/hygiene/hygiene-list";

export const metadata = { title: "Buenas prácticas del personal" };

const LIMIT = 400;

export default async function HygieneChecksPage({ params, searchParams }: PageProps<"/m/[module]/buenas-practicas">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === HYGIENE_SLUG);
  if (!form) notFound();

  const f = parseHygieneFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${HYGIENE_SLUG}`;

  let rows: HygieneRow[] = [];
  let total = 0;
  let week: WeekGrid | null = null;

  if (f.view === "week") {
    const days = weekDays(f.week || today);
    const [checks, active] = await Promise.all([
      prisma.hygieneCheck.findMany({
        where: { voidedAt: null, date: { gte: isoToDate(days[0]), lte: isoToDate(days[6]) } },
        orderBy: { date: "asc" },
        include: { rows: true, reviewedBy: { select: { name: true } } },
      }),
      // Solo quienes ya estaban dados de alta esa semana: alguien agregado después no aparece como falta.
      prisma.worker.findMany({
        where: { active: true, createdAt: { lt: isoToDate(addDays(days[6], 1)) } },
        select: { id: true, name: true },
      }),
    ]);
    // Como la hoja en papel: los trabajadores activos de esa semana (los que faltaron se ven con «—»),
    // más los que se revisaron aunque ya estén dados de baja.
    const workers = new Map<string, string>(checks.length ? active.map((w) => [w.id, w.name]) : []);
    const cells: WeekGrid["cells"] = {};
    for (const c of checks) {
      const iso = dateToISO(c.date);
      for (const r of c.rows) {
        workers.set(r.workerId, r.workerName);
        cells[`${r.workerId}|${iso}`] = CRITERIA_KEYS.filter((k) => !r[k]).length;
      }
    }
    // Lunes a viernes siempre; sábado y domingo solo si tienen revisión.
    const withCheck = new Set(checks.map((c) => dateToISO(c.date)));
    week = {
      days: days.filter((d, i) => i < 5 || withCheck.has(d)),
      week: days[0],
      checks: Object.fromEntries(checks.map((c) => [dateToISO(c.date), { id: c.id, reviewer: c.reviewedBy.name }])),
      workers: [...workers].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es")),
      cells,
    };
  } else {
    const where: Prisma.HygieneCheckWhereInput = {
      ...(f.from || f.to ? { date: { ...(f.from ? { gte: isoToDate(f.from) } : {}), lte: isoToDate(f.to || f.from) } } : {}),
      ...(f.status === "all" ? { voidedAt: null } : f.status === "obs" ? { conforming: false, voidedAt: null } : { voidedAt: { not: null } }),
    };
    const [checks, count] = await Promise.all([
      prisma.hygieneCheck.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: LIMIT,
        include: { reviewedBy: { select: { name: true } }, rows: { select: { workerName: true, conforming: true } } },
      }),
      prisma.hygieneCheck.count({ where }),
    ]);
    total = count;
    rows = checks.map((c) => ({
      id: c.id,
      folio: c.folio,
      date: dateToISO(c.date),
      reviewer: c.reviewedBy.name,
      workers: c.rows.length,
      observations: c.rows.filter((r) => !r.conforming).length,
      names: c.rows.map((r) => r.workerName).join(" "),
      voided: !!c.voidedAt,
    }));
  }

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}`}
        backLabel={moduleLabel(mod.number, mod.name)}
        eyebrow={`Módulo ${mod.number} · ${form.codes.join(" / ")}`}
        title={form.title}
        actions={
          perms.canSubmitForms && (
            <>
              <ButtonLink href={`${base}/trabajadores`} variant="secondary" size="lg">
                <Users /> Trabajadores
              </ButtonLink>
              <ButtonLink href={`${base}/nueva`} variant="brand" size="lg">
                <ClipboardPlus /> {form.newLabel}
              </ButtonLink>
            </>
          )
        }
      />
      <HygieneList base={base} rows={rows} total={total} truncated={total > LIMIT} filters={f} week={week} today={today} />
    </>
  );
}
