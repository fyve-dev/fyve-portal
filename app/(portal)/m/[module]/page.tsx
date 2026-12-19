import { ChevronRight, Folder } from "lucide-react";
import Link from "next/link";
import { requireModule } from "@/lib/dal";
import { formsForModule } from "@/lib/forms/registry";
import { loadModuleDocs } from "@/lib/module-docs";
import { ModuleIcon } from "@/lib/module-icons";
import { findSection, moduleLabel, sectionHref, sectionLabel, sectionsForModule } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { DocumentList } from "@/components/documents/document-list";
import { NewDocumentsButton } from "@/components/documents/new-documents";
import { FormCards } from "@/components/modules/form-cards";
import { Card, PageHeader } from "@/components/ui/card";

export async function generateMetadata({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const mod = await prisma.module.findUnique({ where: { slug }, select: { number: true, name: true } });
  return { title: mod ? moduleLabel(mod.number, mod.name) : "Módulo" };
}

export default async function ModulePage({ params }: PageProps<"/m/[module]">) {
  const { module: slug } = await params;
  const { module: mod, perms } = await requireModule(slug);

  const docs = await loadModuleDocs(mod.id);
  const sections = sectionsForModule(mod.number);
  const allForms = formsForModule(mod.number);
  // Con carpetas, aquí solo queda lo que no está en ninguna.
  const forms = allForms.filter((f) => !findSection(mod.number, f.section));
  const rows = docs.filter((d) => !findSection(mod.number, d.section));
  const hasSections = sections.length > 0;

  const docsSection = (!hasSections || rows.length > 0) && (
    <section key="docs" aria-labelledby="docs-h">
      <h2 id="docs-h" className={hasSections ? "mb-3" : "sr-only"}>
        {hasSections ? "Documentos sin carpeta" : "Documentos"}
      </h2>
      <DocumentList moduleSlug={mod.slug} rows={rows} canUpload={perms.canUploadDocs} />
    </section>
  );

  const formsSection = (!hasSections || forms.length > 0) && (
    <section key="forms" aria-labelledby="forms-h">
      <h2 id="forms-h" className="mb-3">
        Registros
      </h2>
      <FormCards moduleSlug={mod.slug} forms={forms} canSubmit={perms.canSubmitForms} />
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
        actions={perms.canUploadDocs && <NewDocumentsButton moduleId={mod.id} moduleNumber={mod.number} sections={sections} />}
      />

      <div className="grid grid-cols-1 gap-10">
        {hasSections && (
          <section aria-labelledby="sections-h">
            <h2 id="sections-h" className="sr-only">
              Carpetas
            </h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {sections.map((s) => {
                const nForms = allForms.filter((f) => f.section === s.key).length;
                const nDocs = docs.filter((d) => d.section === s.key && d.status !== "OBSOLETO").length;
                return (
                  <li key={s.key}>
                    <Link href={sectionHref(mod.slug, s)} className="pressable block h-full rounded-[var(--radius-card)]">
                      <Card className="flex h-full items-center gap-4 p-4 sm:p-5">
                        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200/70">
                          <Folder className="size-8" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xl font-semibold">{sectionLabel(s)}</span>
                          <span className="block text-[15px] text-ink-2">{s.description}</span>
                          <span className="mt-1 block text-[13px] text-ink-3 tabular-nums">
                            {[
                              nForms > 0 && `${nForms} ${nForms === 1 ? "formulario" : "formularios"}`,
                              nDocs > 0 && `${nDocs} ${nDocs === 1 ? "documento" : "documentos"}`,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Vacía"}
                          </span>
                        </span>
                        <ChevronRight className="size-6 shrink-0 text-ink-3" />
                      </Card>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {/* Con formatos digitales, los registros van primero: es lo que se usa a diario. */}
        {forms.length > 0 ? [formsSection, docsSection] : [docsSection, formsSection]}
      </div>
    </>
  );
}
