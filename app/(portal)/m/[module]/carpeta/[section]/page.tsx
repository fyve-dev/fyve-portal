import { Folder } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { formsForModule } from "@/lib/forms/registry";
import { loadModuleDocs } from "@/lib/module-docs";
import { moduleLabel, sectionLabel, sectionsForModule } from "@/lib/modules";
import { DocumentList } from "@/components/documents/document-list";
import { NewDocumentsButton } from "@/components/documents/new-documents";
import { FormCards } from "@/components/modules/form-cards";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Carpeta" };

/** Carpeta de un módulo (4.1 POES, 4.2 Químicos). El permiso es el del módulo. */
export default async function SectionPage({ params }: PageProps<"/m/[module]/carpeta/[section]">) {
  const { module: slug, section: sectionSlug } = await params;
  const { module: mod, perms } = await requireModule(slug);
  const sections = sectionsForModule(mod.number);
  const section = sections.find((s) => s.slug === sectionSlug);
  if (!section) notFound();

  const docs = (await loadModuleDocs(mod.id)).filter((d) => d.section === section.key);
  const forms = formsForModule(mod.number).filter((f) => f.section === section.key);

  const docsSection = (
    <section key="docs" aria-labelledby="docs-h">
      <h2 id="docs-h" className="mb-3">
        Documentos
      </h2>
      <DocumentList moduleSlug={mod.slug} rows={docs} canUpload={perms.canUploadDocs} emptyTitle="Esta carpeta aún no tiene documentos" />
    </section>
  );
  const formsSection = (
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
        backHref={`/m/${mod.slug}`}
        backLabel={moduleLabel(mod.number, mod.name)}
        eyebrow={
          <span className="flex items-center gap-2">
            <Folder className="size-5 text-brand-600" /> Carpeta del módulo {mod.number}
          </span>
        }
        title={sectionLabel(section)}
        description={section.description}
        actions={
          perms.canUploadDocs && <NewDocumentsButton moduleId={mod.id} moduleNumber={mod.number} sections={sections} defaultSection={section.key} />
        }
      />
      <div className="grid grid-cols-1 gap-10">{forms.length > 0 ? [formsSection, docsSection] : [docsSection, formsSection]}</div>
    </>
  );
}
