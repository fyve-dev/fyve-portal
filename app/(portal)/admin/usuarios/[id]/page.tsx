import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { modulePermissions } from "@/lib/module-access";
import { Badge, PageHeader } from "@/components/ui/card";
import { AccessMatrix } from "@/components/admin/access-matrix";
import { AccountPanel } from "@/components/admin/account-panel";

export default async function UserDetailPage({ params }: PageProps<"/admin/usuarios/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const [user, modules] = await Promise.all([
    prisma.user.findUnique({ where: { id }, include: { moduleAccess: true } }),
    prisma.module.findMany({ orderBy: { order: "asc" } }),
  ]);
  if (!user) notFound();

  const accessBy = new Map(user.moduleAccess.map((a) => [a.moduleId, a]));
  const rows = modules.map((m) => {
    const a = accessBy.get(m.id);
    return {
      moduleId: m.id,
      number: m.number,
      name: m.name,
      ...modulePermissions(a),
    };
  });

  const catalogs = { canManageProducts: user.canManageProducts, canManageSuppliers: user.canManageSuppliers };

  return (
    <>
      <PageHeader
        backHref="/admin/usuarios"
        backLabel="Usuarios"
        eyebrow={`@${user.username}`}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {user.name}
            {user.role === "admin" && <Badge tone="blue">Administrador</Badge>}
            {user.banned && <Badge tone="red">Desactivado</Badge>}
          </span>
        }
        description={user.jobTitle}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:items-start">
        <section className="min-w-0">
          <h2 className="mb-1">Permisos</h2>
          {user.role === "admin" ? (
            <p className="text-ink-2">Los administradores tienen acceso completo a todos los módulos y catálogos.</p>
          ) : (
            <>
              <p className="mb-4 text-[15px] text-ink-2">Marca lo que esta persona puede hacer en los catálogos y en cada módulo. Documentos y Formularios requieren Ver y se eligen por separado. Solo los administradores pueden anular registros.</p>
              <AccessMatrix key={JSON.stringify([rows, catalogs])} userId={user.id} initialRows={rows} initialCatalogs={catalogs} />
            </>
          )}
        </section>
        <AccountPanel
          user={{
            id: user.id,
            name: user.name,
            jobTitle: user.jobTitle ?? "",
            role: user.role === "admin" ? "admin" : "employee",
            active: !user.banned,
          }}
          isSelf={user.id === admin.id}
        />
      </div>
    </>
  );
}
