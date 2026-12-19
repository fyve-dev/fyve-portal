import { requireCatalog } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/card";
import { SupplierList } from "@/components/catalog/supplier-list";

export const metadata = { title: "Proveedores" };

export default async function SuppliersAdminPage() {
  await requireCatalog("suppliers");
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, legalName: true, rfc: true, city: true, phone: true, active: true },
  });
  return (
    <>
      <PageHeader
        backHref="/"
        eyebrow="Catálogos"
        title="Proveedores"
        description="Catálogo que aparece en los formularios. Toca un proveedor para ver o editar sus datos."
      />
      <SupplierList suppliers={suppliers} />
    </>
  );
}
