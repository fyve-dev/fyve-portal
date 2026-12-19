import "server-only";
import { runningBalances, type BalanceMovement } from "./chemicals";
import { prisma } from "./prisma";

/** Saldo actual de cada químico y saldo que quedó después de cada movimiento vigente. */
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
  for (const [chemicalId, list] of byChemical) {
    const r = runningBalances(list);
    current.set(chemicalId, r.balance);
    last.set(chemicalId, new Date(list.reduce((max, m) => Math.max(max, m.occurredAt.getTime()), 0)));
    for (const [id, balance] of r.after) after.set(id, balance);
  }
  return { current, last, after };
}
