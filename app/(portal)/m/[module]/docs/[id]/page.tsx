import { Download, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
import { findSection, moduleLabel, sectionHref, sectionLabel, sectionsForModule } from "@/lib/modules";
import { statusMeta, typeLabel } from "@/lib/documents";
import { prisma } from "@/lib/prisma";
import { formatBytes, formatDateTime } from "@/lib/utils";
import { buttonClass } from "@/components/ui/button";
import { Badge, Card, PageHeader } from "@/components/ui/card";
import { EditDocumentButton, NewVersionButton } from "@/components/documents/document-actions";
import { FileIcon } from "@/components/documents/file-icon";

export default async function DocumentPage({ params }: PageProps<"/m/[module]/docs/[id]">) {
  const { module: slug, id } = await params;
  const { module: mod, perms } = await requireModule(slug);

  const doc = await prisma.document.findFirst({
    where: { id, moduleId: mod.id },
    include: {
      versions: { orderBy: { version: "desc" }, include: { uploadedBy: { select: { name: true } } } },
    },
  });
  if (!doc) notFound();

  const current = doc.versions.find((v) => v.id === doc.currentVersionId) ?? doc.versions[0];
  const st = statusMeta(doc.status);
  const section = findSection(mod.number, doc.section);

  return (
    <>
      <PageHeader
        backHref={section ? sectionHref(mod.slug, section) : `/m/${mod.slug}`}
        backLabel={section ? sectionLabel(section) : moduleLabel(mod.number, mod.name)}
        eyebrow={
          <span className="flex items-center gap-2">
            {doc.code && <span className="font-mono">{doc.code}</span>}
            <span>{typeLabel(doc.type)}</span>
          </span>
        }
        title={doc.title}
        description={doc.description}
        actions={
          perms.canUploadDocs && (
            <>
              <EditDocumentButton
                sections={sectionsForModule(mod.number)}
                doc={{
                  id: doc.id,
                  code: doc.code ?? "",
                  title: doc.title,
                  description: doc.description ?? "",
                  type: doc.type,
                  status: doc.status,
                  section: section?.key ?? "",
                }}
              />
              <NewVersionButton documentId={doc.id} moduleId={mod.id} moduleNumber={mod.number} nextVersion={(doc.versions[0]?.version ?? 0) + 1} />
            </>
          )
        }
      />

      {current && (
        <Card className="mb-8 flex flex-wrap items-center gap-4 p-5 sm:p-6">
          <FileIcon mimeType={current.mimeType} className="size-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">Versión {current.version}</span>
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            <div className="mt-0.5 truncate text-sm text-ink-3">
              {current.fileName} · {formatBytes(current.size)} · {formatDateTime(current.createdAt)} · {current.uploadedBy.name}
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <a
              href={`/api/files/${current.id}`}
              target="_blank"
              rel="noopener"
              className={buttonClass({ variant: "secondary", size: "lg" }, "flex-1 sm:flex-none")}
            >
              <ExternalLink /> Abrir
            </a>
            <a href={`/api/files/${current.id}?download=1`} className={buttonClass({ variant: "primary", size: "lg" }, "flex-1 sm:flex-none")}>
              <Download /> Descargar
            </a>
          </div>
        </Card>
      )}

      <h2 className="mb-3">Historial de versiones</h2>
      <Card className="overflow-hidden">
        <ol className="divide-y divide-line">
          {doc.versions.map((v) => (
            <li key={v.id} className="flex min-h-18 items-center gap-4 px-4 py-3.5 sm:px-6 transition-colors duration-150 hover:bg-canvas/70">
              <div className="w-11 shrink-0 font-mono text-[15px] font-medium text-ink-2">v{v.version}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate">{v.fileName}</span>
                  {v.id === doc.currentVersionId && <Badge tone="green">Actual</Badge>}
                </div>
                <div className="text-sm text-ink-3">
                  {formatDateTime(v.createdAt)} · {v.uploadedBy.name} · {formatBytes(v.size)}
                </div>
                {v.changeNotes && <p className="mt-1 text-[15px] text-ink-2">{v.changeNotes}</p>}
              </div>
              <a
                href={`/api/files/${v.id}?download=1`}
                className="pressable grid size-11 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
                aria-label={`Descargar versión ${v.version}`}
              >
                <Download className="size-5" />
              </a>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
