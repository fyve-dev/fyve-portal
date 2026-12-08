"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DocumentStatus, DocumentType } from "@prisma/client";
import { audit } from "./audit";
import { isOwnBlobUrl } from "./blob";
import { getModulePerms, requireUser } from "./dal";
import { prisma } from "./prisma";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const fileSchema = z.object({
  url: z.url().refine(isOwnBlobUrl, "Archivo inválido"),
  pathname: z.string().min(1),
  fileName: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  mimeType: z.string().max(200).default("application/octet-stream"),
});

const metaSchema = z.object({
  code: z
    .string()
    .trim()
    .max(40)
    .transform((s) => s.toUpperCase() || null),
  title: z.string().trim().min(1, "Escribe un título").max(200),
  description: z
    .string()
    .trim()
    .max(2000)
    .transform((s) => s || null)
    .optional(),
  type: z.enum(DocumentType),
});

async function requireUploadPerm(moduleId: string) {
  const user = await requireUser();
  const perms = await getModulePerms(user, moduleId);
  if (!perms?.canUploadDocs) throw new Error("No tienes permiso para modificar documentos en este módulo.");
  return user;
}

function moduleRevalidate(moduleId: string) {
  return prisma.module.findUnique({ where: { id: moduleId }, select: { slug: true } }).then((m) => {
    if (m) revalidatePath(`/m/${m.slug}`, "layout");
    revalidatePath("/");
  });
}

const createSchema = metaSchema.extend({
  moduleId: z.string().min(1),
  status: z.enum(DocumentStatus).default("VIGENTE"),
  file: fileSchema,
});

export async function createDocument(input: z.input<typeof createSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { moduleId, file, ...meta } = parsed.data;
  try {
    const user = await requireUploadPerm(moduleId);
    const doc = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: { ...meta, moduleId, createdById: user.id },
      });
      const v = await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          version: 1,
          blobUrl: file.url,
          pathname: file.pathname,
          fileName: file.fileName,
          size: file.size,
          mimeType: file.mimeType,
          uploadedById: user.id,
        },
      });
      await tx.document.update({ where: { id: doc.id }, data: { currentVersionId: v.id } });
      await audit(
        {
          userId: user.id,
          action: "document.create",
          entity: "Document",
          entityId: doc.id,
          summary: `Creó ${meta.code ?? ""} ${meta.title}`.trim(),
          after: { ...meta, file: file.fileName },
        },
        tx,
      );
      return doc;
    });
    await moduleRevalidate(moduleId);
    return { ok: true, data: { id: doc.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const versionSchema = z.object({
  documentId: z.string().min(1),
  changeNotes: z
    .string()
    .trim()
    .max(2000)
    .transform((s) => s || null),
  file: fileSchema,
});

export async function addDocumentVersion(input: z.input<typeof versionSchema>): Promise<ActionResult> {
  const parsed = versionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { documentId, changeNotes, file } = parsed.data;
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { ok: false, error: "Documento no encontrado" };
    const user = await requireUploadPerm(doc.moduleId);
    await prisma.$transaction(async (tx) => {
      const last = await tx.documentVersion.aggregate({ where: { documentId }, _max: { version: true } });
      const version = (last._max.version ?? 0) + 1;
      const v = await tx.documentVersion.create({
        data: {
          documentId,
          version,
          blobUrl: file.url,
          pathname: file.pathname,
          fileName: file.fileName,
          size: file.size,
          mimeType: file.mimeType,
          changeNotes,
          uploadedById: user.id,
        },
      });
      await tx.document.update({ where: { id: documentId }, data: { currentVersionId: v.id } });
      await audit(
        {
          userId: user.id,
          action: "document.new_version",
          entity: "Document",
          entityId: documentId,
          summary: `Subió versión ${version} de ${doc.code ?? ""} ${doc.title}`.trim(),
          after: { version, file: file.fileName, changeNotes },
        },
        tx,
      );
    });
    await moduleRevalidate(doc.moduleId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const updateSchema = metaSchema.extend({
  documentId: z.string().min(1),
  status: z.enum(DocumentStatus),
});

export async function updateDocument(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { documentId, ...data } = parsed.data;
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { ok: false, error: "Documento no encontrado" };
    const user = await requireUploadPerm(doc.moduleId);
    await prisma.$transaction(async (tx) => {
      await tx.document.update({ where: { id: documentId }, data });
      await audit(
        {
          userId: user.id,
          action: "document.update",
          entity: "Document",
          entityId: documentId,
          summary: `Editó ${data.code ?? ""} ${data.title}`.trim(),
          before: { code: doc.code, title: doc.title, description: doc.description, type: doc.type, status: doc.status },
          after: data,
        },
        tx,
      );
    });
    await moduleRevalidate(doc.moduleId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
