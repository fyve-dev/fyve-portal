import "server-only";
import { localToDate, minMovementDate, peakAvailable, runningBalances, type BalanceMovement } from "./chemicals";
import { prisma } from "./prisma";

/** Saldo actual de cada químico, saldo después de cada movimiento vigente y lo más que se puede sacar con fecha atrasada. */
export async function loadBalances() {
  const all = await prisma.chemicalMovement.findMany({
    where: { voidedAt: null },
    select: { id: true, chemicalId: true, type: true, quantity: true, occurredAt: true, createdAt: true },
  });
  const byChemical = new Map<string, BalanceMovement[]>();
  for (const { chemicalId, ...m } of all) {
    const list = byChemical.get(chemicalId);
    if (list) list.push(m);
    else byChemical.set(chemicalId, [m]);
  }
  const current = new Map<string, number>();
  const last = new Map<string, Date>();
  const after = new Map<string, number>();
  const peak = new Map<string, number>();
  const since = localToDate(minMovementDate(), "00:00");
  for (const [chemicalId, list] of byChemical) {
    const r = runningBalances(list);
    current.set(chemicalId, r.balance);
    peak.set(chemicalId, peakAvailable(list, since));
    last.set(chemicalId, new Date(list.reduce((max, m) => Math.max(max, m.occurredAt.getTime()), 0)));
    for (const [id, balance] of r.after) after.set(id, balance);
  }
  return { current, last, after, peak };
}
