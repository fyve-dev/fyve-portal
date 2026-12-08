import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

/**
 * Solo exponemos por HTTP lo que el portal usa. Todo lo demás (admin/*, update-user,
 * change-password, delete-user, sign-up…) queda bloqueado: los cambios de cuentas
 * pasan por lib/users-actions.ts, que valida, audita y nunca borra usuarios.
 */
const ALLOWED = {
  GET: new Set(["/get-session"]),
  POST: new Set(["/sign-in/username", "/sign-out"]),
};

function authPath(req: NextRequest) {
  return req.nextUrl.pathname.replace(/^\/api\/auth/, "").replace(/\/+$/, "") || "/";
}

export function GET(req: NextRequest) {
  if (!ALLOWED.GET.has(authPath(req))) return new NextResponse("Not found", { status: 404 });
  return handler.GET(req);
}

export function POST(req: NextRequest) {
  if (!ALLOWED.POST.has(authPath(req))) return new NextResponse("Not found", { status: 404 });
  return handler.POST(req);
}
