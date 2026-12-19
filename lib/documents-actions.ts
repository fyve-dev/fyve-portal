"use server";

import { head } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { z } from "./zod-es";
import { failResult, UserError } from "./errors";
import { DocumentStatus, DocumentType } from "@prisma/client";
import { audit } from "./audit";
import { baseContentType, isAllowedContentType, isOwnBlobUrl } from "./blob";
import { getModulePerms, requireUser } from "./dal";
import { findSection } from "./modules";
import { prisma } from "./prisma";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/**
 * Del cliente solo aceptamos la URL y el nombre original para mostrar.
 * Ruta, tamaño y tipo se leen de Blob en el servidor (verifyUploadedFile).
 */
const fileSchema = z.object({
  url: z.url().refine(isOwnBlobUrl, "Archivo inválido"),
  fileName: z.string().trim().min(1).max(255),
});

type VerifiedFile = { url: string; pathname: string; fileName: string; size: number; mimeType: string };

/**
 * Verifica en Blob que el archivo exista, que se haya subido a la carpeta del módulo destino
 * (docs/<número>/…) y que no esté ya registrado en otro documento. Así nadie puede "mover"
 * a un módulo propio un archivo de otro módulo al que no tiene acceso.
 */
async function verifyUploadedFile(file: z.infer<typeof fileSchema>, moduleId: string): Promise<VerifiedFile> {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { number: true } });
  if (!mod) throw new UserError("Módulo no encontrado");

  let meta;
  try {
    meta = await head(file.url);
  } catch {
    throw new UserError("No se encontró el archivo subido. Intenta de nuevo.");
  }
  if (!meta.pathname.startsWith(`docs/${mod.number}/`)) throw new UserError("El archivo no pertenece a este módulo.");
  const mimeType = baseContentType(meta.contentType);
  if (!isAllowedContentType(mimeType)) throw new UserError("Tipo de archivo no permitido.");

  const taken = await prisma.documentVersion.findFirst({ where: { blobUrl: meta.url }, select: { id: true } });
  if (taken) throw new UserError("Este archivo ya está registrado en otro documento.");

  return { url: meta.url, pathname: meta.pathname, fileName: file.fileName, size: meta.size, mimeType };
}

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
  /** Carpeta del módulo ("4.2"); "" = sin carpeta. Si no se manda, no cambia. */
  section: z
    .string()
    .max(8)
    .transform((s) => s || null)
    .optional(),
});

/** La carpeta debe existir en ese módulo. */
async function checkSection(moduleId: string, section: string | null | undefined) {
  if (!section) return;
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { number: true } });
  if (!mod || !findSection(mod.number, section)) throw new UserError("Esa carpeta no existe en este módulo.");
}

async function requireUploadPerm(moduleId: string) {
  const user = await requireUser();
  const perms = await getModulePerms(user, moduleId);
  if (!perms?.canUploadDocs) throw new UserError("No tienes permiso para modificar documentos en este módulo.");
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
  const { moduleId, file: uploaded, ...meta } = parsed.data;
  try {
    const user = await requireUploadPerm(moduleId);
    await checkSection(moduleId, meta.section);
    const file = await verifyUploadedFile(uploaded, moduleId);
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
    return failResult(e, "documents");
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

export async function addDocumentVersion(input: z.input<typeof versionSchema>): Promise<ActionResult<{ version: number }>> {
  const parsed = versionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { documentId, changeNotes } = parsed.data;
  try {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) return { ok: false, error: "Documento no encontrado" };
    const user = await requireUploadPerm(doc.moduleId);
    const file = await verifyUploadedFile(parsed.data.file, doc.moduleId);

    const version = await prisma.$transaction(async (tx) => {
      // Bloquea la fila del documento: dos publicaciones simultáneas se serializan
      // y cada una obtiene su propio número de versión.
      await tx.$queryRaw`SELECT id FROM "document" WHERE id = ${documentId} FOR UPDATE`;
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
      return version;
    });
    await moduleRevalidate(doc.moduleId);
    return { ok: true, data: { version } };
  } catch (e) {
    return failResult(e, "documents");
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
    await checkSection(doc.moduleId, data.section);
    await prisma.$transaction(async (tx) => {
      await tx.document.update({ where: { id: documentId }, data });
      await audit(
        {
          userId: user.id,
          action: "document.update",
          entity: "Document",
          entityId: documentId,
          summary: `Editó ${data.code ?? ""} ${data.title}`.trim(),
          before: { code: doc.code, title: doc.title, description: doc.description, type: doc.type, status: doc.status, section: doc.section },
          after: data,
        },
        tx,
      );
    });
    await moduleRevalidate(doc.moduleId);
    return { ok: true };
  } catch (e) {
    return failResult(e, "documents");
  }
}
