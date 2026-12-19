import { requireCatalog } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/card";
import { ProductAdmin, type AdminProduct } from "@/components/catalog/product-admin";

export const metadata = { title: "Productos" };

export default async function ProductsAdminPage() {
  await requireCatalog("products");
  const products = await prisma.product.findMany({
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, photoUrl: true, active: true, updatedAt: true, _count: { select: { entries: true } } },
  });
  const rows: AdminProduct[] = products.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    photoUrl: p.photoUrl,
    active: p.active,
    updatedAt: p.updatedAt.toISOString(),
    entryCount: p._count.entries,
  }));

  return (
    <>
      <PageHeader
        backHref="/"
        eyebrow="Catálogos"
        title="Productos"
        description="Catálogo que aparece en los formularios. Toca un producto para editarlo, agregarle foto o archivarlo."
      />
      <ProductAdmin products={rows} />
    </>
  );
}
