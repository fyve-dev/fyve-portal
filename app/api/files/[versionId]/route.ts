import { get } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { BLOB_ACCESS, INLINE_SAFE_TYPES, baseContentType } from "@/lib/blob";
import { getModulePerms, getSessionUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

/**
 * Descarga/visualización de una versión de documento, con control de acceso.
 * ?download=1 fuerza descarga; si no, se abre en el navegador.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/files/[versionId]">) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("No autenticado", { status: 401 });

  const { versionId } = await ctx.params;
  const version = await prisma.documentVersion.findUnique({
    where: { id: versionId },
    select: { blobUrl: true, fileName: true, mimeType: true, document: { select: { moduleId: true } } },
  });
  if (!version) return new NextResponse("No encontrado", { status: 404 });

  const perms = await getModulePerms(user, version.document.moduleId);
  if (!perms) return new NextResponse("Sin acceso", { status: 403 });

  const download = request.nextUrl.searchParams.has("download");

  const asciiName = version.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");

  if (BLOB_ACCESS === "public") {
    const url = new URL(version.blobUrl);
    if (download) url.searchParams.set("download", "1");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  }

  const blob = await get(version.blobUrl, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new NextResponse("No encontrado", { status: 404 });

  // El tipo se toma de Blob (no de la base de datos ni del cliente). Solo PDF e imágenes
  // rasterizadas se muestran en el navegador; todo lo demás se descarga, para que ningún
  // archivo subido pueda ejecutar scripts con la sesión de quien lo abre.
  const contentType = baseContentType(blob.blob.contentType);
  const inline = !download && INLINE_SAFE_TYPES.has(contentType);
  return new NextResponse(blob.stream, {
    headers: {
      "Content-Type": inline ? contentType : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(version.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
