import "server-only";
import { DEPARTMENT_KEYS, historyStart, type DepartmentKey } from "./cleaning";
import { dateToISO, isoToDate } from "./entries";
import { prisma } from "./prisma";

/** Lista vigente y lo necesario para saber qué está pendiente o atrasado en cualquier fecha ≥ `from`. */
export async function loadCleaningStatus(from: string) {
  const [items, done, first] = await Promise.all([
    prisma.cleaningItem.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    prisma.cleaningLogRow.findMany({
      where: { done: true, item: { active: true, frequency: { not: "DIARIO" } }, log: { voidedAt: null, date: { gte: isoToDate(historyStart(from)) } } },
      select: { itemId: true, log: { select: { date: true } } },
    }),
    prisma.cleaningLog.groupBy({ by: ["department"], where: { voidedAt: null }, _min: { date: true } }),
  ]);
  const doneDates: Record<string, string[]> = {};
  for (const r of done) (doneDates[r.itemId] ??= []).push(dateToISO(r.log.date));
  const per = <T,>(fn: (k: DepartmentKey) => T) => Object.fromEntries(DEPARTMENT_KEYS.map((k) => [k, fn(k)])) as Record<DepartmentKey, T>;
  return {
    items: per((k) =>
      items
        .filter((i) => i.department === k)
        .map((i) => ({ id: i.id, areaKey: i.areaKey, name: i.name, frequency: i.frequency, trackedSince: dateToISO(i.trackedSince) })),
    ),
    doneDates,
    since: per((k) => {
      const min = first.find((f) => f.department === k)?._min.date;
      return min ? dateToISO(min) : null;
    }),
  };
}
