import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Badge, Card, PageHeader } from "@/components/ui/card";
import { NewUserButton } from "@/components/admin/new-user";

export const metadata = { title: "Usuarios y permisos" };

export default async function UsersPage() {
  await requireAdmin();
  const users = await prisma.user.findMany({
    orderBy: [{ banned: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      jobTitle: true,
      banned: true,
      _count: { select: { moduleAccess: true } },
    },
  });

  return (
    <>
      <PageHeader
        eyebrow="Administración"
        title="Usuarios y permisos"
        description="Crea cuentas para el personal y decide qué módulos puede ver cada persona."
        actions={<NewUserButton />}
      />
      <Card className="overflow-hidden">
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} className="group flex min-h-18 items-center gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-canvas/70 active:bg-canvas">
                <div className="grid size-11 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-sm font-semibold text-ink-2">
                  {u.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase())
                    .join("")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={u.banned ? "font-medium text-ink-3 line-through" : "font-medium"}>{u.name}</span>
                    {u.role === "admin" && <Badge tone="blue">Administrador</Badge>}
                    {u.banned && <Badge tone="red">Desactivado</Badge>}
                  </div>
                  <div className="text-sm text-ink-3">
                    @{u.username}
                    {u.jobTitle && ` · ${u.jobTitle}`}
                  </div>
                </div>
                <div className="hidden text-sm text-ink-3 sm:block">
                  {u.role === "admin"
                    ? "Todos los módulos"
                    : u._count.moduleAccess === 0
                      ? "Sin módulos"
                      : u._count.moduleAccess === 1
                        ? "1 módulo"
                        : `${u._count.moduleAccess} módulos`}
                </div>
                <ChevronRight className="size-5 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
