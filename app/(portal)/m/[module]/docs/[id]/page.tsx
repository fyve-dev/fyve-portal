import { ChevronLeft, Download, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/dal";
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

  return (
    <>
      <Link
        href={`/m/${mod.slug}`}
        className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink"
      >
        <ChevronLeft className="size-4" /> {mod.number}. {mod.name}
      </Link>
      <PageHeader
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
                doc={{
                  id: doc.id,
                  code: doc.code ?? "",
                  title: doc.title,
                  description: doc.description ?? "",
                  type: doc.type,
                  status: doc.status,
                }}
              />
              <NewVersionButton documentId={doc.id} moduleId={mod.id} moduleNumber={mod.number} nextVersion={(doc.versions[0]?.version ?? 0) + 1} />
            </>
          )
        }
      />

      {current && (
        <Card className="mb-8 flex flex-wrap items-center gap-4 p-5">
          <FileIcon mimeType={current.mimeType} className="size-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">Versión {current.version}</span>
              <Badge tone={st.tone}>{st.label}</Badge>
            </div>
            <div className="mt-0.5 truncate text-[13px] text-ink-3">
              {current.fileName} · {formatBytes(current.size)} · {formatDateTime(current.createdAt)} · {current.uploadedBy.name}
            </div>
          </div>
          <div className="flex gap-2">
            <a href={`/api/files/${current.id}`} target="_blank" rel="noopener" className={buttonClass({ variant: "secondary" })}>
              <ExternalLink /> Abrir
            </a>
            <a href={`/api/files/${current.id}?download=1`} className={buttonClass({ variant: "primary" })}>
              <Download /> Descargar
            </a>
          </div>
        </Card>
      )}

      <h2 className="mb-3">Historial de versiones</h2>
      <Card className="overflow-hidden">
        <ol className="divide-y divide-line">
          {doc.versions.map((v) => (
            <li key={v.id} className="flex items-start gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-canvas/70">
              <div className="w-10 shrink-0 pt-0.5 font-mono text-[13px] font-medium text-ink-2">v{v.version}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="truncate">{v.fileName}</span>
                  {v.id === doc.currentVersionId && <Badge tone="green">Actual</Badge>}
                </div>
                <div className="text-[13px] text-ink-3">
                  {formatDateTime(v.createdAt)} · {v.uploadedBy.name} · {formatBytes(v.size)}
                </div>
                {v.changeNotes && <p className="mt-1 text-sm text-ink-2">{v.changeNotes}</p>}
              </div>
              <a
                href={`/api/files/${v.id}?download=1`}
                className="pressable grid size-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-ink/[0.06] hover:text-ink active:bg-ink/10"
                aria-label={`Descargar versión ${v.version}`}
              >
                <Download className="size-4" />
              </a>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
