import { requireCatalog } from "@/lib/dal";
import { PageHeader } from "@/components/ui/card";
import { SupplierForm } from "@/components/catalog/supplier-form";

export const metadata = { title: "Nuevo proveedor" };

export default async function NewSupplierPage() {
  await requireCatalog("suppliers");
  return (
    <>
      <PageHeader backHref="/admin/proveedores" backLabel="Proveedores" eyebrow="Catálogos" title="Nuevo proveedor" />
      <SupplierForm />
    </>
  );
}
