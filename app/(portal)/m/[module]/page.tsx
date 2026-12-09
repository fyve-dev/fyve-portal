import { ClipboardList, PackagePlus } from "lucide-react";
import Link from "next/link";
import { requireModule } from "@/lib/dal";
import { ModuleIcon } from "@/lib/module-icons";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { DocumentList, type DocRow } from "@/components/documents/document-list";
import { NewDocumentsButton } from "@/components/documents/new-documents";
import { ButtonLink } from "@/components/ui/button";
import { formsForModule } from "@/lib/forms/registry";
import { moduleLabel } from "@/lib/modules";

export async function generateMetadata({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const mod = await prisma.module.findUnique({ where: { slug }, select: { number: true, name: true } });
  return { title: mod ? moduleLabel(mod.number, mod.name) : "Módulo" };
}

export default async function ModulePage({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);

  const docs = await prisma.document.findMany({
    where: { moduleId: mod.id },
    orderBy: [{ code: "asc" }, { title: "asc" }],
    include: { currentVersion: { select: { id: true, version: true, fileName: true, mimeType: true, size: true, createdAt: true } } },
  });

  const forms = formsForModule(mod.number);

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

  const docsSection = (
    <section aria-labelledby="docs-h" className={forms.length ? undefined : "mb-10"}>
      <h2 id="docs-h" className="sr-only">
        Documentos
      </h2>
      <DocumentList moduleSlug={mod.slug} rows={rows} canUpload={perms.canUploadDocs} />
    </section>
  );

  const formsSection = (
    <section aria-labelledby="forms-h" className={forms.length ? "mb-10" : undefined}>
      <h2 id="forms-h" className="mb-3">
        Registros
      </h2>
      {forms.length === 0 ? (
        <Card>
          <EmptyState icon={<ClipboardList />} title="Formatos digitales en camino">
            Aquí se llenarán los registros (FCAL / FMTTO) de este módulo, con folio, firmas e historial.
          </EmptyState>
        </Card>
      ) : (
        <ul className={forms.length > 1 ? "grid gap-4 md:grid-cols-2" : "grid gap-4"}>
          {forms.map((f) => (
            <li key={f.slug}>
              <Card className="flex h-full flex-col gap-4 p-4 sm:p-5">
                <Link href={`/m/${mod.slug}/${f.slug}`} className="pressable flex items-start gap-4 rounded-xl">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    <PackagePlus className="size-7" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-ink-3">{f.codes.join(" · ")}</span>
                    <span className="block text-lg font-semibold">{f.title}</span>
                    <span className="block text-[15px] text-ink-2">{f.description}</span>
                  </span>
                </Link>
                <div className="mt-auto flex flex-wrap gap-2">
                  {perms.canSubmitForms && (
                    <ButtonLink href={`/m/${mod.slug}/${f.slug}/nueva`} variant="brand" size="lg" className="flex-1">
                      <PackagePlus /> {f.newLabel}
                    </ButtonLink>
                  )}
                  <ButtonLink href={`/m/${mod.slug}/${f.slug}`} variant="secondary" size="lg" className="flex-1">
                    <ClipboardList /> Ver registros
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <PageHeader
        backHref="/modulos"
        backLabel="Módulos"
        eyebrow={
          <span className="flex items-center gap-2">
            <ModuleIcon number={mod.number} className="size-5 text-brand-600" /> Módulo
          </span>
        }
        title={moduleLabel(mod.number, mod.name)}
        actions={perms.canUploadDocs && <NewDocumentsButton moduleId={mod.id} moduleNumber={mod.number} />}
      />

      {/* Con formatos digitales, los registros van primero: es lo que se usa a diario. */}
      {forms.length > 0 ? (
        <>
          {formsSection}
          {docsSection}
        </>
      ) : (
        <>
          {docsSection}
          {formsSection}
        </>
      )}
    </>
  );
}
