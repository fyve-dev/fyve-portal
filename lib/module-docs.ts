import "server-only";
import type { DocRow } from "@/components/documents/document-list";
import { prisma } from "./prisma";

/** Documentos de un módulo, listos para `DocumentList`, con su carpeta (null = sin carpeta). */
export async function loadModuleDocs(moduleId: string): Promise<(DocRow & { section: string | null })[]> {
  const docs = await prisma.document.findMany({
    where: { moduleId },
    orderBy: [{ code: "asc" }, { title: "asc" }],
    include: { currentVersion: { select: { id: true, version: true, fileName: true, mimeType: true, size: true, createdAt: true } } },
  });
  return docs.map((d) => ({
    id: d.id,
    code: d.code,
    title: d.title,
    type: d.type,
    status: d.status,
    section: d.section,
    version: d.currentVersion?.version ?? 0,
    versionId: d.currentVersion?.id ?? null,
    fileName: d.currentVersion?.fileName ?? "",
    mimeType: d.currentVersion?.mimeType ?? "",
    updatedAt: (d.currentVersion?.createdAt ?? d.updatedAt).toISOString(),
  }));
}
