import { forbidden, notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { todayISO, type EntryLineKey, type UnitKey } from "@/lib/entries";
import { moduleHasForm } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { EntryWizard, type WizardData } from "@/components/entries/entry-wizard";

export const metadata = { title: "Nueva entrada" };

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

export default async function NewEntryPage({ params }: PageProps<"/m/[module]/entradas/nueva">) {
  const { module: slug } = await params;
  const { user, module: mod, perms } = await requireModule(slug);
  if (!moduleHasForm(mod.number, "entradas")) notFound();
  if (!perms.canSubmitForms) forbidden();

  const since = daysAgo(180);
  const [products, suppliers, mine, pairs, lastPairs, lastMine] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, photoUrl: true, updatedAt: true },
    }),
    prisma.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, code: true, name: true } }),
    // Lo que más registra este usuario (últimos 6 meses): va hasta arriba.
    prisma.stockEntry.groupBy({
      by: ["productId"],
      where: { receivedById: user.id, voidedAt: null, createdAt: { gte: since } },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    // Proveedores que han surtido cada producto (todos los usuarios, último año).
    prisma.stockEntry.groupBy({
      by: ["productId", "supplierId"],
      where: { voidedAt: null, createdAt: { gte: daysAgo(365) } },
      _count: { _all: true },
    }),
    // Última unidad y precio por producto + proveedor (para prellenar).
    prisma.stockEntry.findMany({
      where: { voidedAt: null, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      distinct: ["productId", "supplierId"],
      select: { productId: true, supplierId: true, unit: true, unitPrice: true },
    }),
    prisma.stockEntry.findFirst({ where: { receivedById: user.id }, orderBy: { createdAt: "desc" }, select: { line: true } }),
  ]);

  const frequentProductIds = mine
    .sort((a, b) => b._count._all - a._count._all || (b._max.createdAt?.getTime() ?? 0) - (a._max.createdAt?.getTime() ?? 0))
    .slice(0, 8)
    .map((m) => m.productId);

  const productSuppliers: Record<string, string[]> = {};
  for (const p of pairs.sort((a, b) => b._count._all - a._count._all)) (productSuppliers[p.productId] ??= []).push(p.supplierId);

  const lastByPair: WizardData["lastByPair"] = {};
  const lastUnitByProduct: Record<string, UnitKey> = {};
  for (const e of lastPairs) {
    lastByPair[`${e.productId}|${e.supplierId}`] = { unit: e.unit, unitPrice: e.unitPrice.toFixed(2) };
    lastUnitByProduct[e.productId] ??= e.unit; // ordenado por fecha: el primero es el más reciente
  }

  const data: WizardData = {
    moduleId: mod.id,
    moduleSlug: mod.slug,
    userId: user.id,
    userName: user.name,
    today: todayISO(),
    lastLine: (lastMine?.line ?? "VENTA_GENERAL") as EntryLineKey,
    products: products.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
    suppliers,
    frequentProductIds,
    productSuppliers,
    lastByPair,
    lastUnitByProduct,
  };

  return <EntryWizard data={data} />;
}
