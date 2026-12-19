import { ClipboardPlus } from "lucide-react";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { moduleLabel } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { monthDays, monthOf } from "@/lib/temperatures";
import { parseWaterFilters, WATER_SLUG } from "@/lib/water";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { WaterList, type WaterRow } from "@/components/water/water-list";

export const metadata = { title: "Cloro residual y pH en agua" };

const LIMIT = 400;

export default async function WaterChecksPage({ params, searchParams }: PageProps<"/m/[module]/cloro">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === WATER_SLUG);
  if (!form) notFound();

  const f = parseWaterFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${WATER_SLUG}`;
  const month = f.view === "month" ? f.month || monthOf(today) : null;

  let where: Prisma.WaterCheckWhereInput;
  if (month) {
    const days = monthDays(month);
    where = { voidedAt: null, date: { gte: isoToDate(days[0]), lte: isoToDate(days[days.length - 1]) } };
  } else {
    where = {
      ...(f.from || f.to ? { date: { ...(f.from ? { gte: isoToDate(f.from) } : {}), lte: isoToDate(f.to || f.from) } } : {}),
      ...(f.status === "void" ? { voidedAt: { not: null } } : { voidedAt: null, ...(f.status === "dev" ? { conforming: false } : {}) }),
    };
  }
  const [checks, total] = await Promise.all([
    prisma.waterCheck.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: LIMIT,
      include: { recordedBy: { select: { name: true } } },
    }),
    prisma.waterCheck.count({ where }),
  ]);
  const rows: WaterRow[] = checks.map((c) => ({
    id: c.id,
    folio: c.folio,
    date: dateToISO(c.date),
    recorder: c.recordedBy.name,
    chlorinePpm: Number(c.chlorinePpm),
    chlorineOk: c.chlorineOk,
    chlorineRange: { min: Number(c.chlorineMin), max: Number(c.chlorineMax) },
    ph: Number(c.ph),
    phOk: c.phOk,
    phRange: { min: Number(c.phMin), max: Number(c.phMax) },
    voided: !!c.voidedAt,
  }));

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}`}
        backLabel={moduleLabel(mod.number, mod.name)}
        eyebrow={`Módulo ${mod.number} · ${form.codes.join(" / ")}`}
        title={form.title}
        actions={
          perms.canSubmitForms && (
            <ButtonLink href={`${base}/nueva`} variant="brand" size="lg">
              <ClipboardPlus /> {form.newLabel}
            </ButtonLink>
          )
        }
      />
      <WaterList base={base} rows={rows} total={total} truncated={total > LIMIT} filters={f} month={month} today={today} />
    </>
  );
}
