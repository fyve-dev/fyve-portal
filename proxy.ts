import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Chequeo optimista: si no hay cookie de sesión, manda a /login.
 * La validación real (sesión vigente, permisos) ocurre en lib/dal.ts.
 */
export function proxy(request: NextRequest) {
  const hasSession = Boolean(getSessionCookie(request));
  const { pathname, search } = request.nextUrl;

  // /login siempre pasa: una cookie presente puede ser de una sesión ya revocada.
  // La página de login verifica la sesión real y redirige si es válida.
  if (pathname === "/login") return NextResponse.next();
  if (!hasSession) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|icon.png|apple-icon.png|manifest.webmanifest|fyve-logo.png|robots.txt).*)"],
};
