import { isRealISO } from "./entries";

/** Recupera el primer paso que puede completarse con los catálogos actuales. */
export function recoverEntryDraft<T extends { step: number; productId: string; supplierId: string; date: string }>(
  draft: T,
  data: { today: string; products: { id: string }[]; suppliers: { id: string }[] },
): T {
  const next = { ...draft, step: Number.isInteger(draft.step) ? Math.max(0, Math.min(5, draft.step)) : 0 };
  if (!isRealISO(next.date) || next.date > data.today) {
    next.date = data.today;
    next.step = 0;
  }
  if (!data.products.some((p) => p.id === next.productId)) {
    next.productId = "";
    next.step = Math.min(next.step, 1);
  }
  if (!data.suppliers.some((s) => s.id === next.supplierId)) {
    next.supplierId = "";
    next.step = Math.min(next.step, 2);
  }
  return next;
}
