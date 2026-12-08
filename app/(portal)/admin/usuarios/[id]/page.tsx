import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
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
      canView: a?.canView ?? false,
      canUploadDocs: a?.canUploadDocs ?? false,
      canSubmitForms: a?.canSubmitForms ?? false,
      canSignAsInspector: a?.canSignAsInspector ?? false,
      canApprove: a?.canApprove ?? false,
    };
  });

  return (
    <>
      <Link href="/admin/usuarios" className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink">
        <ChevronLeft className="size-4" /> Usuarios
      </Link>
      <PageHeader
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
        <section>
          <h2 className="mb-1">Módulos y permisos</h2>
          {user.role === "admin" ? (
            <p className="text-ink-2">Los administradores tienen acceso completo a todos los módulos.</p>
          ) : (
            <>
              <p className="mb-4 text-sm text-ink-2">Marca lo que esta persona puede hacer en cada módulo.</p>
              <AccessMatrix userId={user.id} initialRows={rows} />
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
