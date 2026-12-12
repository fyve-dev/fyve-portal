import { PackagePlus } from "lucide-react";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { requireModule } from "@/lib/dal";
import { compareCodes, dateToISO, isoToDate, parseEntryFilters, todayISO } from "@/lib/entries";
import { formsForModule } from "@/lib/forms/registry";
import { prisma } from "@/lib/prisma";
import { moduleLabel } from "@/lib/modules";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { EntryList, type EntryRow, type FilterOptions } from "@/components/entries/entry-list";

export const metadata = { title: "Entradas" };

const LIMIT = 500;

export default async function EntriesPage({ params, searchParams }: PageProps<"/m/[module]/entradas">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  const form = formsForModule(mod.number).find((f) => f.slug === "entradas");
  if (!form) notFound();

  const f = parseEntryFilters(await searchParams);

  // Todos los filtros se combinan (Y). La búsqueda de texto es local (instantánea y sin acentos).
  const where: Prisma.StockEntryWhereInput = {
    ...(f.from || f.to ? { date: { ...(f.from ? { gte: isoToDate(f.from) } : {}), lte: isoToDate(f.to || f.from) } } : {}),
    ...(f.product ? { productId: f.product } : {}),
    ...(f.supplier ? { supplierId: f.supplier } : {}),
    ...(f.user ? { receivedById: f.user } : {}),
    ...(f.line !== "all" ? { line: f.line } : {}),
    // Conformes, No conformes y Anuladas nunca se mezclan (las no conformes no entran al almacén).
    ...(f.status === "ok" ? { conforming: true, voidedAt: null } : f.status === "nc" ? { conforming: false, voidedAt: null } : { voidedAt: { not: null } }),
  };

  // Opciones de los filtros: solo productos, proveedores y personas que tienen entradas.
  const [entries, total, sum, products, suppliers, users] = await Promise.all([
    prisma.stockEntry.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: LIMIT,
      include: { receivedBy: { select: { name: true } } },
    }),
    prisma.stockEntry.count({ where }),
    prisma.stockEntry.aggregate({ where: { AND: [where, { voidedAt: null }] }, _sum: { total: true } }),
    prisma.product.findMany({ where: { entries: { some: {} } }, select: { id: true, code: true, name: true } }),
    prisma.supplier.findMany({ where: { entries: { some: {} } }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { stockEntries: { some: {} } }, select: { id: true, name: true, username: true }, orderBy: { name: "asc" } }),
  ]);

  const options: FilterOptions = {
    products: products
      .sort((a, b) => a.name.localeCompare(b.name, "es") || compareCodes(a.code, b.code))
      .map((p) => ({ value: p.id, label: p.name, hint: `Código ${p.code}` })),
    suppliers: suppliers.map((s) => ({ value: s.id, label: s.name, hint: `Clave ${s.code}` })),
    users: users.map((u) => ({ value: u.id, label: u.name, hint: u.username ? `@${u.username}` : undefined })),
  };

  const rows: EntryRow[] = entries.map((e) => ({
    id: e.id,
    formatCode: e.formatCode,
    folio: e.folio,
    date: dateToISO(e.date),
    docType: e.docType,
    docNumber: e.docNumber,
    productCode: e.productCode,
    productName: e.productName,
    supplierName: e.supplierName,
    quantity: e.quantity.toString(),
    unit: e.unit,
    total: e.total.toString(),
    lot: e.lot,
    receivedBy: e.receivedBy.name,
    conforming: e.conforming,
    voided: !!e.voidedAt,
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
            <ButtonLink href={`/m/${mod.slug}/entradas/nueva`} variant="brand" size="lg">
              <PackagePlus /> {form.newLabel}
            </ButtonLink>
          )
        }
      />
      <EntryList
        moduleSlug={mod.slug}
        rows={rows}
        total={total}
        sumTotal={sum._sum.total?.toString() ?? "0"}
        truncated={total > LIMIT}
        filters={f}
        options={options}
        today={todayISO()}
      />
    </>
  );
}
