import { get } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { BLOB_ACCESS } from "@/lib/blob";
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
  const disposition = `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(version.fileName)}`;

  if (BLOB_ACCESS === "public") {
    const url = new URL(version.blobUrl);
    if (download) url.searchParams.set("download", "1");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  }

  const blob = await get(version.blobUrl, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new NextResponse("No encontrado", { status: 404 });
  return new NextResponse(blob.stream, {
    headers: {
      "Content-Type": version.mimeType,
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
    },
  });
}
