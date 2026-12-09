import { ClipboardList } from "lucide-react";
import { requireModule } from "@/lib/dal";
import { ModuleIcon } from "@/lib/module-icons";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { DocumentList, type DocRow } from "@/components/documents/document-list";
import { NewDocumentsButton } from "@/components/documents/new-documents";

export async function generateMetadata({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const mod = await prisma.module.findUnique({ where: { slug }, select: { number: true, name: true } });
  return { title: mod ? `${mod.number}. ${mod.name}` : "Módulo" };
}

export default async function ModulePage({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);

  const docs = await prisma.document.findMany({
    where: { moduleId: mod.id },
    orderBy: [{ code: "asc" }, { title: "asc" }],
    include: { currentVersion: { select: { id: true, version: true, fileName: true, mimeType: true, size: true, createdAt: true } } },
  });

  const rows: DocRow[] = docs.map((d) => ({
    id: d.id,
    code: d.code,
    title: d.title,
    type: d.type,
    status: d.status,
    version: d.currentVersion?.version ?? 0,
    versionId: d.currentVersion?.id ?? null,
    fileName: d.currentVersion?.fileName ?? "",
    mimeType: d.currentVersion?.mimeType ?? "",
    updatedAt: (d.currentVersion?.createdAt ?? d.updatedAt).toISOString(),
  }));

  return (
    <>
      <PageHeader
        backHref="/"
        backLabel="Inicio"
        eyebrow={
          <span className="flex items-center gap-2">
            <ModuleIcon number={mod.number} className="size-5 text-brand-600" /> Módulo {mod.number}
          </span>
        }
        title={mod.name}
        actions={perms.canUploadDocs && <NewDocumentsButton moduleId={mod.id} moduleNumber={mod.number} />}
      />

      <section aria-labelledby="docs-h" className="mb-10">
        <h2 id="docs-h" className="sr-only">
          Documentos
        </h2>
        <DocumentList moduleSlug={mod.slug} rows={rows} canUpload={perms.canUploadDocs} />
      </section>

      <section aria-labelledby="forms-h">
        <h2 id="forms-h" className="mb-3">
          Registros
        </h2>
        <Card>
          <EmptyState icon={<ClipboardList />} title="Formatos digitales en camino">
            Aquí se llenarán los registros (FCAL / FMTTO) de este módulo, con folio, firmas e historial.
          </EmptyState>
        </Card>
      </section>
    </>
  );
}
