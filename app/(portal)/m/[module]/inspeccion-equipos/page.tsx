import type { Prisma } from "@prisma/client";
import { ClipboardPlus, ListChecks } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { dateToISO, isoToDate, todayISO } from "@/lib/entries";
import { EQUIPMENT_SLUG, isDue, parseEquipmentFilters, reviewStatus } from "@/lib/equipment";
import { loadEquipmentStatus } from "@/lib/equipment-data";
import { formsForModule } from "@/lib/forms/registry";
import { itemAt, type ItemChange } from "@/lib/frequency";
import { moduleLabel } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { initials, monthDays, monthOf } from "@/lib/temperatures";
import { EquipmentList, type EquipmentMonth, type EquipmentRow } from "@/components/equipment/equipment-list";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Inspección de equipos" };

const LIMIT = 400;

export default async function EquipmentLogsPage({ params, searchParams }: PageProps<"/m/[module]/inspeccion-equipos">) {
  const { module: slug } = await params;
  const { module: mod, perms, user } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === EQUIPMENT_SLUG);
  if (!form) notFound();

  const f = parseEquipmentFilters(await searchParams);
  const today = todayISO();
  const base = `/m/${mod.slug}/${EQUIPMENT_SLUG}`;

  const [status, todayLog, list, sheet] = await Promise.all([
    loadEquipmentStatus(today),
    prisma.equipmentLog.findFirst({
      where: { voidedAt: null, date: isoToDate(today) },
      select: { id: true, _count: { select: { rows: { where: { ok: false } } } } },
    }),
    f.view === "list" ? loadList(f) : null,
    f.view === "month" ? loadMonth(f.month || monthOf(today)) : null,
  ]);
  const due = status.items
    .filter((i) => i.frequency !== "DIARIO")
    .map((i) => reviewStatus(i, today, status.reviews[i.id] ?? [], status.since))
    .filter(isDue);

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
              <ButtonLink href={`${base}/equipos`} variant="secondary" size="lg">
                <ListChecks /> Equipos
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
      <EquipmentList
        base={base}
        rows={list?.rows ?? []}
        total={list?.total ?? 0}
        truncated={(list?.total ?? 0) > LIMIT}
        filters={f}
        month={sheet && { ...sheet, since: status.since }}
        today={today}
        todayCard={{ logId: todayLog?.id ?? null, failures: todayLog?._count.rows ?? 0, pending: due.length, overdue: due.filter((s) => s.overdue).length }}
        canSubmit={perms.canSubmitForms}
      />
    </>
  );
}

async function loadList(f: ReturnType<typeof parseEquipmentFilters>): Promise<{ rows: EquipmentRow[]; total: number }> {
  const where: Prisma.EquipmentLogWhereInput = {
    ...(f.from || f.to ? { date: { ...(f.from ? { gte: isoToDate(f.from) } : {}), lte: isoToDate(f.to || f.from) } } : {}),
    ...(f.status === "void" ? { voidedAt: { not: null } } : { voidedAt: null, ...(f.status === "issues" ? { conforming: false } : {}) }),
  };
  const [logs, total] = await Promise.all([
    prisma.equipmentLog.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: LIMIT,
      include: { recordedBy: { select: { name: true } }, rows: { where: { ok: false }, select: { itemName: true }, orderBy: { position: "asc" } } },
    }),
    prisma.equipmentLog.count({ where }),
  ]);
  return {
    total,
    rows: logs.map((l) => ({ id: l.id, folio: l.folio, date: dateToISO(l.date), recorder: l.recordedBy.name, failures: l.rows.map((r) => r.itemName), voided: !!l.voidedAt })),
  };
}

/** La hoja del mes: equipos × días. */
async function loadMonth(month: string): Promise<Omit<EquipmentMonth, "since">> {
  const days = monthDays(month);
  const [logs, all] = await Promise.all([
    prisma.equipmentLog.findMany({
      where: { voidedAt: null, date: { gte: isoToDate(days[0]), lte: isoToDate(days[days.length - 1]) } },
      orderBy: { date: "asc" },
      include: { rows: true, recordedBy: { select: { name: true } } },
    }),
    prisma.equipmentItem.findMany(),
  ]);
  // Renglones de la hoja: la lista que estaba vigente al capturar cada registro, reconstruida con la bitácora.
  // Así, editar o quitar un equipo después no cambia las hojas pasadas.
  const changes: Record<string, ItemChange[]> = {};
  if (logs.length > 0) {
    const first = new Date(Math.min(...logs.map((l) => l.createdAt.getTime())));
    const events = await prisma.auditLog.findMany({
      where: { entity: "EquipmentItem", action: { in: ["equipment_item.update", "equipment_item.archive", "equipment_item.restore"] }, at: { gt: first } },
      select: { entityId: true, at: true, before: true },
    });
    for (const e of events) (changes[e.entityId!] ??= []).push({ at: e.at, before: e.before as ItemChange["before"] });
  }
  const position = new Map(all.map((i) => [i.id, i.position]));
  const items = new Map<string, EquipmentMonth["items"][number]>();
  const addListAt = (at: Date) => {
    for (const i of all) {
      const was = itemAt(i, changes[i.id] ?? [], at);
      if (was) items.set(i.id, { id: i.id, name: was.name, frequency: was.frequency });
    }
  };
  for (const l of logs) {
    addListAt(l.createdAt);
    for (const r of l.rows) items.set(r.itemId, { id: r.itemId, name: r.itemName, frequency: r.frequency });
  }
  // En el mes en curso manda lo vigente; lo ya quitado conserva el renglón que tenía.
  if (month === monthOf(todayISO())) addListAt(new Date());
  return {
    month,
    days,
    items: [...items.values()].sort((a, b) => position.get(a.id)! - position.get(b.id)!),
    logs: logs.map((l) => ({
      id: l.id,
      date: dateToISO(l.date),
      initials: initials(l.recordedBy.name),
      recorder: l.recordedBy.name,
      cells: Object.fromEntries(l.rows.map((r) => [r.itemId, r.ok])),
    })),
  };
}
