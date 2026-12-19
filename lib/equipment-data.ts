import "server-only";
import { dateToISO, isoToDate } from "./entries";
import type { Review } from "./equipment";
import { historyStart } from "./frequency";
import { prisma } from "./prisma";

/** Lista vigente y lo necesario para saber qué está pendiente, atrasado o con falla en cualquier fecha ≥ `from`. */
export async function loadEquipmentStatus(from: string) {
  const [items, done, first] = await Promise.all([
    prisma.equipmentItem.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    prisma.equipmentLogRow.findMany({
      where: { item: { active: true, frequency: { not: "DIARIO" } }, log: { voidedAt: null, date: { gte: isoToDate(historyStart(from)) } } },
      select: { itemId: true, ok: true, log: { select: { date: true } } },
    }),
    prisma.equipmentLog.aggregate({ where: { voidedAt: null }, _min: { date: true } }),
  ]);
  const reviews: Record<string, Review[]> = {};
  for (const r of done) (reviews[r.itemId] ??= []).push({ date: dateToISO(r.log.date), ok: r.ok });
  return {
    items: items.map((i) => ({ id: i.id, name: i.name, frequency: i.frequency, trackedSince: dateToISO(i.trackedSince) })),
    reviews,
    /** Primer registro: lo anterior no cuenta como faltante ni atrasado. */
    since: first._min.date ? dateToISO(first._min.date) : null,
  };
}
