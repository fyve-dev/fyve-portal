import { ChevronRight, FolderOpen } from "lucide-react";
import Link from "next/link";
import { getAccessibleModules, requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";

export default async function HomePage() {
  const user = await requireUser();
  const modules = await getAccessibleModules(user);
  const counts = await prisma.document.groupBy({
    by: ["moduleId"],
    where: { moduleId: { in: modules.map((m) => m.id) }, status: { not: "OBSOLETO" } },
    _count: true,
  });
  const countBy = new Map(counts.map((c) => [c.moduleId, c._count]));
  const firstName = user.name.split(" ")[0];

  return (
    <>
      <PageHeader
        eyebrow="Sistema de gestión de calidad · FSSC 22000"
        title={`Hola, ${firstName}`}
        description="Elige un módulo para consultar documentos o llenar registros."
      />
      {modules.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderOpen />} title="Aún no tienes módulos asignados">
            Pide al administrador que te dé acceso a los módulos con los que trabajas.
          </EmptyState>
        </Card>
      ) : (
        <ul className="appear grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => {
            const n = countBy.get(m.id) ?? 0;
            return (
              <li key={m.id}>
                <Link
                  href={`/m/${m.slug}`}
                  className="lift group flex h-full items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 shadow-[var(--shadow-card)] ring-1 ring-line/70 hover:ring-ink/15"
                >
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 font-mono text-[15px] font-semibold text-brand-700 tabular-nums">
                    {m.number}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="leading-snug font-medium">{m.name}</div>
                    <div className="mt-0.5 text-[13px] text-ink-3">
                      {n === 0 ? "Sin documentos" : n === 1 ? "1 documento" : `${n} documentos`}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-3 transition-[transform,color] duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-ink-2" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
