import type { Prisma } from "@prisma/client";
import { ClipboardPlus, ListChecks } from "lucide-react";
import { notFound } from "next/navigation";
import { CLEANING_SLUG, DEPARTMENT_KEYS, itemAt, type ItemChange, parseCleaningFilters, periodStatus } from "@/lib/cleaning";
import { loadCleaningStatus } from "@/lib/cleaning-data";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { moduleLabel } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { initials, monthDays, monthOf } from "@/lib/temperatures";
import { CleaningList, type CleaningMonth, type CleaningRow, type TodayCard } from "@/components/cleaning/cleaning-list";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Checklist de limpieza" };

const LIMIT = 400;

export default async function CleaningLogsPage({ params, searchParams }: PageProps<"/m/[module]/limpieza">) {
  const { module: slug } = await params;
  const { module: mod, perms, user } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === CLEANING_SLUG);
  if (!form) notFound();

  const f = parseCleaningFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${CLEANING_SLUG}`;

  const department = f.department || DEPARTMENT_KEYS[0];
  const [status, todayLogs, list, sheet] = await Promise.all([
    loadCleaningStatus(today),
    prisma.cleaningLog.findMany({
      where: { voidedAt: null, date: isoToDate(today) },
      select: { id: true, department: true, _count: { select: { rows: { where: { done: false } } } } },
    }),
    f.view === "list" ? loadList(f) : null,
    f.view === "month" ? loadMonth(department, f.month || monthOf(today)) : null,
  ]);

  const todayCards: TodayCard[] = DEPARTMENT_KEYS.map((department) => {
    const log = todayLogs.find((l) => l.department === department);
    const pending = status.items[department]
      .filter((i) => i.frequency !== "DIARIO")
      .map((i) => periodStatus(i, today, status.doneDates[i.id] ?? [], status.since[department]))
      .filter((s) => !s.doneOn);
    return { department, logId: log?.id ?? null, notDone: log?._count.rows ?? 0, pending: pending.length, overdue: pending.filter((s) => s.overdue).length };
  });

  return (
    <>
      <PageHeader
        backHref={`/m/${mod.slug}`}
        backLabel={moduleLabel(mod.number, mod.name)}
        eyebrow={`Módulo ${mod.number} · ${form.codes.join(" / ")}`}
        title={form.title}
        actions={
          <>
            {user.isAdmin && (
              <ButtonLink href={`${base}/actividades`} variant="secondary" size="lg">
                <ListChecks /> Actividades
              </ButtonLink>
            )}
            {perms.canSubmitForms && (
              <ButtonLink href={`${base}/nueva`} variant="brand" size="lg">
                <ClipboardPlus /> {form.newLabel}
              </ButtonLink>
            )}
          </>
        }
      />
      <CleaningList
        base={base}
        rows={list?.rows ?? []}
        total={list?.total ?? 0}
        truncated={(list?.total ?? 0) > LIMIT}
        filters={f}
        month={sheet && { ...sheet, since: status.since[department] }}
        today={today}
        todayCards={todayCards}
        canSubmit={perms.canSubmitForms}
      />
    </>
  );
}

async function loadList(f: ReturnType<typeof parseCleaningFilters>): Promise<{ rows: CleaningRow[]; total: number }> {
  const where: Prisma.CleaningLogWhereInput = {
    ...(f.department ? { department: f.department } : {}),
    ...(f.from || f.to ? { date: { ...(f.from ? { gte: isoToDate(f.from) } : {}), lte: isoToDate(f.to || f.from) } } : {}),
    ...(f.status === "void" ? { voidedAt: { not: null } } : { voidedAt: null, ...(f.status === "issues" ? { conforming: false } : {}) }),
  };
  const [logs, total] = await Promise.all([
    prisma.cleaningLog.findMany({
      where,
      orderBy: [{ date: "desc" }, { department: "asc" }, { createdAt: "desc" }],
      take: LIMIT,
      include: {
        recordedBy: { select: { name: true } },
        workers: { select: { workerName: true }, orderBy: { workerName: "asc" } },
        rows: { where: { done: false }, select: { itemName: true }, orderBy: { position: "asc" } },
      },
    }),
    prisma.cleaningLog.count({ where }),
  ]);
  return {
    total,
    rows: logs.map((l) => ({
      id: l.id,
      folio: l.folio,
      formatCode: l.formatCode,
      department: l.department,
      date: dateToISO(l.date),
      recorder: l.recordedBy.name,
      workers: l.workers.map((w) => w.workerName),
      notDone: l.rows.map((r) => r.itemName),
      voided: !!l.voidedAt,
    })),
  };
}

/** La hoja del mes de un departamento: actividades × días. */
async function loadMonth(department: CleaningMonth["department"], month: string): Promise<Omit<CleaningMonth, "since">> {
  const days = monthDays(month);
  const end = isoToDate(days[days.length - 1]);
  const [logs, all] = await Promise.all([
    prisma.cleaningLog.findMany({
      where: { department, voidedAt: null, date: { gte: isoToDate(days[0]), lte: end } },
      orderBy: { date: "asc" },
      include: { rows: { include: { item: { select: { position: true } } } }, workers: { select: { workerName: true }, orderBy: { workerName: "asc" } } },
    }),
    prisma.cleaningItem.findMany({ where: { department } }),
  ]);
  // Renglones de la hoja: la lista que estaba vigente al capturar cada registro, incluido lo que no se hizo.
  // Se reconstruye con la bitácora, así que editar o quitar una actividad después no cambia las hojas pasadas.
  const changes: Record<string, ItemChange[]> = {};
  if (logs.length > 0) {
    const first = new Date(Math.min(...logs.map((l) => l.createdAt.getTime())));
    const events = await prisma.auditLog.findMany({
      where: {
        entity: "CleaningItem",
        entityId: { in: all.map((i) => i.id) },
        action: { in: ["cleaning_item.update", "cleaning_item.archive", "cleaning_item.restore"] },
        at: { gt: first },
      },
      select: { entityId: true, at: true, before: true },
    });
    for (const e of events) (changes[e.entityId!] ??= []).push({ at: e.at, before: e.before as ItemChange["before"] });
  }
  const items = new Map<string, CleaningMonth["items"][number] & { position: number }>();
  const addListAt = (at: Date) => {
    for (const i of all) {
      const was = itemAt(i, changes[i.id] ?? [], at);
      if (was) items.set(i.id, { id: i.id, areaKey: i.areaKey, name: was.name, frequency: was.frequency, position: i.position });
    }
  };
  for (const l of logs) {
    addListAt(l.createdAt);
    for (const r of l.rows) items.set(r.itemId, { id: r.itemId, areaKey: r.areaKey, name: r.itemName, frequency: r.frequency, position: r.item.position });
  }
  // En el mes en curso manda lo vigente; lo ya quitado conserva el renglón que tenía.
  if (month === monthOf(todayISO())) addListAt(new Date());
  return {
    department,
    month,
    days,
    items: [...items.values()].sort((a, b) => a.position - b.position).map(({ id, areaKey, name, frequency }) => ({ id, areaKey, name, frequency })),
    logs: logs.map((l) => ({
      id: l.id,
      date: dateToISO(l.date),
      initials: l.workers.map((w) => initials(w.workerName)),
      workers: l.workers.map((w) => w.workerName),
      cells: Object.fromEntries(l.rows.map((r) => [r.itemId, r.done])),
    })),
  };
}
