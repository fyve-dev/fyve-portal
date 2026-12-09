import { requireAdmin } from "@/lib/dal";
import { PageHeader } from "@/components/ui/card";
import { SupplierForm } from "@/components/catalog/supplier-form";

export const metadata = { title: "Nuevo proveedor" };

export default async function NewSupplierPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader backHref="/admin/proveedores" backLabel="Proveedores" eyebrow="Administración" title="Nuevo proveedor" />
      <SupplierForm />
    </>
  );
}
