import { ScrollText } from "lucide-react";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";

export const metadata = { title: "Bitácora de cambios" };
const PAGE_SIZE = 50;

export default async function AuditPage({ searchParams }: PageProps<"/admin/auditoria">) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: { at: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true, username: true } } },
    }),
    prisma.auditLog.count(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        eyebrow="Administración"
        title="Bitácora de cambios"
        description="Quién hizo qué y cuándo. Sirve como evidencia de control documental en auditorías."
      />
      <Card className="overflow-hidden">
        {entries.length === 0 ? (
          <EmptyState icon={<ScrollText />} title="Aún no hay movimientos" />
        ) : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-3">
                <time className="w-40 shrink-0 text-[13px] text-ink-3 tabular-nums">{formatDateTime(e.at)}</time>
                <span className="w-36 shrink-0 truncate text-[13px] font-medium">{e.user?.name ?? "Sistema"}</span>
                <span className="min-w-0 flex-1 text-sm text-ink-2">{e.summary ?? e.action}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm text-ink-3" aria-label="Paginación">
          <span>
            Página {page} de {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <ButtonLink href={`?page=${page - 1}`} variant="secondary" size="sm">
                Anterior
              </ButtonLink>
            )}
            {page < pages && (
              <ButtonLink href={`?page=${page + 1}`} variant="secondary" size="sm">
                Siguiente
              </ButtonLink>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
