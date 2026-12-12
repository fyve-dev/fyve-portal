import { ClipboardPlus } from "lucide-react";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { initials, isSlot, monthDays, monthOf, parseTempFilters, TEMP_SLUG } from "@/lib/temperatures";
import { prisma } from "@/lib/prisma";
import { moduleLabel } from "@/lib/modules";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { TempList, type MonthData, type TempRow } from "@/components/temperatures/temp-list";

export const metadata = { title: "Temperaturas de cámaras y equipos" };

const LIMIT = 400;

export default async function TempLogsPage({ params, searchParams }: PageProps<"/m/[module]/temperaturas">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === TEMP_SLUG);
  if (!form) notFound();

  const f = parseTempFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${TEMP_SLUG}`;

  let rows: TempRow[] = [];
  let total = 0;
  let month: MonthData | null = null;

  if (f.view === "month") {
    const m = f.month || monthOf(today);
    const days = monthDays(m);
    const logs = await prisma.tempLog.findMany({
      where: {
        voidedAt: null,
        date: {
          gte: isoToDate(days[0]),
          lte: isoToDate(days[days.length - 1]),
        },
      },
      orderBy: [{ date: "asc" }, { slot: "asc" }],
      include: { readings: true, recordedBy: { select: { name: true } } },
    });
    month = {
      month: m,
      days,
      logs: logs
        .filter((l) => isSlot(l.slot))
        .map((l) => ({
          id: l.id,
          date: dateToISO(l.date),
          slot: l.slot as 6 | 12,
          initials: initials(l.recordedBy.name),
          recorder: l.recordedBy.name,
          readings: Object.fromEntries(
            l.readings.map((r) => [
              r.unitKey,
              {
                temp: r.tempC === null ? null : Number(r.tempC),
                oos: r.outOfService,
                ok: r.conforming,
                // Lo guardado en la lectura, no lo vigente: la hoja de un mes pasado no cambia.
                name: r.unitName,
                min: r.minC === null ? null : Number(r.minC),
                max: r.maxC === null ? null : Number(r.maxC),
              },
            ]),
          ),
        })),
    };
  } else {
    const where: Prisma.TempLogWhereInput = {
      ...(f.from || f.to
        ? {
            date: {
              ...(f.from ? { gte: isoToDate(f.from) } : {}),
              lte: isoToDate(f.to || f.from),
            },
          }
        : {}),
      ...(f.status === "all" ? { voidedAt: null } : f.status === "dev" ? { conforming: false, voidedAt: null } : { voidedAt: { not: null } }),
    };
    const [logs, count] = await Promise.all([
      prisma.tempLog.findMany({
        where,
        orderBy: [{ date: "desc" }, { slot: "desc" }, { createdAt: "desc" }],
        take: LIMIT,
        include: {
          recordedBy: { select: { name: true } },
          readings: {
            where: { conforming: false },
            select: { unitName: true },
          },
        },
      }),
      prisma.tempLog.count({ where }),
    ]);
    total = count;
    rows = logs.map((l) => ({
      id: l.id,
      folio: l.folio,
      date: dateToISO(l.date),
      slot: l.slot,
      recorder: l.recordedBy.name,
      deviations: l.readings.map((r) => r.unitName),
      voided: !!l.voidedAt,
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
            <ButtonLink href={`${base}/nueva`} variant="brand" size="lg">
              <ClipboardPlus /> {form.newLabel}
            </ButtonLink>
          )
        }
      />
      <TempList base={base} rows={rows} total={total} truncated={total > LIMIT} filters={f} month={month} today={today} />
    </>
  );
}
