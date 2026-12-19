import { notFound } from "next/navigation";
import { requireCatalog } from "@/lib/dal";
import { pick, SUPPLIER_FIELDS } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/card";
import { SupplierForm } from "@/components/catalog/supplier-form";

export async function generateMetadata({ params }: PageProps<"/admin/proveedores/[id]">) {
  const { id } = await params;
  const s = await prisma.supplier.findUnique({ where: { id }, select: { name: true } });
  return { title: s?.name ?? "Proveedor" };
}

export default async function SupplierPage({ params }: PageProps<"/admin/proveedores/[id]">) {
  await requireCatalog("suppliers");
  const { id } = await params;
  const s = await prisma.supplier.findUnique({ where: { id }, include: { _count: { select: { entries: true } } } });
  if (!s) notFound();
  const { _count } = s;
  const data = { id: s.id, active: s.active, ...pick(s, SUPPLIER_FIELDS) };

  return (
    <>
      <PageHeader
        backHref="/admin/proveedores"
        backLabel="Proveedores"
        eyebrow={`Proveedor ${s.code}`}
        title={s.name}
        description={
          _count.entries > 0
            ? `${_count.entries} ${_count.entries === 1 ? "entrada registrada" : "entradas registradas"}. Los registros anteriores conservan el nombre con el que se capturaron.`
            : undefined
        }
      />
      <SupplierForm key={s.updatedAt.toISOString()} supplier={{ ...data, entryCount: _count.entries }} />
    </>
  );
}
